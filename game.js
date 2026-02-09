const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const CANVAS_WIDTH = 400;
const CANVAS_HEIGHT = 600;
const ROAD_X = 50;
const ROAD_WIDTH = 300;

const CAR_TYPES = {
    SPORT: { width: 34, height: 60, maxSpeed: 22, accel: 0.24, friction: 0.04, handling: 6.2, weight: 0.8 },
    TRUCK: { width: 42, height: 75, maxSpeed: 15, accel: 0.14, friction: 0.03, handling: 3.8, weight: 1.5 },
    SEDAN: { width: 38, height: 68, maxSpeed: 18, accel: 0.18, friction: 0.05, handling: 5.0, weight: 1.0 }
};

const MISSIONS = [
    { name: "The Small Bank", goalDist: 1000, reqAvg: 60 },
    { name: "Downtown Heist", goalDist: 2000, reqAvg: 70 },
    { name: "Suburban Loot", goalDist: 3500, reqAvg: 75 },
    { name: "Harbor Job", goalDist: 5000, reqAvg: 80 },
    { name: "City Center Vault", goalDist: 7000, reqAvg: 85 },
    { name: "Corporate Reserve", goalDist: 9000, reqAvg: 90 },
    { name: "Federal Mint", goalDist: 12000, reqAvg: 95 },
    { name: "Global Bank", goalDist: 15000, reqAvg: 100 },
    { name: "The Big One", goalDist: 20000, reqAvg: 110 },
    { name: "Impossible Escape", goalDist: 30000, reqAvg: 125 }
];

let gameActive = false;
let frame = 0;
let worldY = 0;
let score = 0;
let currentSpeed = 0;
let totalSpeedAccum = 0;
let topSpeedReached = 0;
let screenShake = 0;

let gameMode = 'STORY';
let arcadeType = 'CLASSIC';
let currentMissionIdx = 0;

// Story Animation State
let introActive = false;
let crew = [];

const player = {
    x: CANVAS_WIDTH / 2,
    y: CANVAS_HEIGHT - 120,
    rotation: 0,
    color: '#00ffcc',
    type: 'SPORT',
    velocityX: 0,
    isCrashed: false
};

let obstacles = [];
let roadside = [];
let particles = [];
let policeCar = null;
const keys = {};

function init() {
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    if ('ontouchstart' in window) document.getElementById('mobile-controls').style.display = 'flex';

    window.addEventListener('keydown', e => { keys[e.code] = true; if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code)) e.preventDefault(); });
    window.addEventListener('keyup', e => keys[e.code] = false);

    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            gameMode = btn.dataset.mode;
            document.getElementById('story-setup').classList.toggle('hidden', gameMode !== 'STORY');
            document.getElementById('arcade-setup').classList.toggle('hidden', gameMode !== 'ARCADE');
        };
    });

    const missionGrid = document.getElementById('mission-selector');
    MISSIONS.forEach((m, i) => {
        const btn = document.createElement('button');
        btn.className = 'mission-btn' + (i === 0 ? ' active' : '');
        btn.innerText = i + 1;
        btn.onclick = () => {
            document.querySelectorAll('.mission-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentMissionIdx = i;
            document.getElementById('mission-desc').innerText = `Mission ${i+1}: ${m.name}. Dist: ${m.goalDist}m, Req Avg: ${m.reqAvg} MPH.`;
        };
        missionGrid.appendChild(btn);
    });

    document.querySelectorAll('.arcade-type-btn').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('.arcade-type-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            arcadeType = btn.dataset.type;
        };
    });

    document.querySelectorAll('.color-btn').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            player.color = btn.dataset.color;
            draw();
        };
    });

    document.querySelectorAll('#type-selector .type-btn').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('#type-selector .type-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            player.type = btn.dataset.type;
            draw();
        };
    });

    document.getElementById('start-btn').onclick = startGame;
    document.getElementById('restart-btn').onclick = () => {
        document.getElementById('game-over').classList.add('hidden');
        document.getElementById('menu').classList.remove('hidden');
        document.getElementById('ui-layer').classList.add('hidden');
        document.getElementById('mission-hud').classList.add('hidden');
        draw();
    };

    setupTouchEvents();
    draw();
}

function setupTouchEvents() {
    const btns = {'up-btn': 'ArrowUp', 'down-btn': 'ArrowDown', 'left-btn': 'ArrowLeft', 'right-btn': 'ArrowRight'};
    Object.entries(btns).forEach(([id, code]) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('touchstart', (e) => { e.preventDefault(); keys[code] = true; });
            el.addEventListener('touchend', () => keys[code] = false);
        }
    });
}

function startGame() {
    gameActive = true;
    score = 0;
    currentSpeed = 0;
    topSpeedReached = 0;
    totalSpeedAccum = 0;
    worldY = 0;
    frame = 0;
    screenShake = 0;
    player.x = CANVAS_WIDTH / 2;
    player.velocityX = 0;
    player.isCrashed = false;
    obstacles = [];
    roadside = [];
    particles = [];
    policeCar = null;

    document.getElementById('menu').classList.add('hidden');
    document.getElementById('ui-layer').classList.remove('hidden');

    if (gameMode === 'STORY') {
        document.getElementById('mission-hud').classList.remove('hidden');
        const m = MISSIONS[currentMissionIdx];
        document.getElementById('hud-req-dist').innerText = m.goalDist;
        document.getElementById('hud-req-speed').innerText = m.reqAvg;

        // Trigger stick figure intro
        introActive = true;
        setupIntro();
    } else {
        document.getElementById('mission-hud').classList.add('hidden');
        introActive = false;
    }

    gameLoop();
}

function setupIntro() {
    crew = [];
    for (let i = 0; i < 3; i++) {
        crew.push({
            x: 80 + Math.random() * 40,
            y: player.y - 100 + Math.random() * 40,
            targetX: player.x,
            targetY: player.y,
            speed: 2 + Math.random() * 1.5,
            entered: false,
            offsetY: (i - 1) * 10
        });
    }
}

function gameLoop() {
    if (!gameActive) return;
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

function gameOver(reason = "CRASHED!", msg = "") {
    gameActive = false;
    const avg = frame > 0 ? (totalSpeedAccum / frame) * 12 : 0;
    document.getElementById('final-score').innerText = Math.floor(score) + "m";
    document.getElementById('final-time').innerText = (frame / 60).toFixed(1) + "s";
    document.getElementById('final-avg').innerText = Math.floor(avg) + " MPH";
    document.getElementById('final-top').innerText = Math.floor(topSpeedReached * 12) + " MPH";
    document.getElementById('over-title').innerText = reason;
    document.getElementById('over-msg').innerText = msg;
    document.getElementById('game-over').classList.remove('hidden');
}

function spawnExplosion(x, y, color, speed = 0) {
    const intensity = Math.max(1, speed / 4);
    screenShake = intensity * 3;
    for (let i = 0; i < Math.floor(15 * intensity); i++) {
        particles.push({
            x, y, vx: (Math.random() - 0.5) * (intensity * 4), vy: (Math.random() - 0.5) * (intensity * 4),
            size: 2 + Math.random() * 3, life: 20 + Math.random() * 30, color: Math.random() > 0.3 ? color : '#333', type: 'pixel'
        });
    }
}

function update() {
    if (introActive) {
        let allEntered = true;
        crew.forEach(c => {
            if (!c.entered) {
                const dx = c.targetX - c.x;
                const dy = c.targetY - c.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                if (dist < 5) {
                    c.entered = true;
                } else {
                    c.x += (dx / dist) * c.speed;
                    c.y += (dy / dist) * c.speed;
                    allEntered = false;
                }
            }
        });
        if (allEntered) introActive = false;
        return; // Skip main game update during intro
    }

    frame++;
    const stats = CAR_TYPES[player.type];
    if (screenShake > 0) screenShake *= 0.85;

    if (!player.isCrashed) {
        if (keys['ArrowUp'] || keys['KeyW']) currentSpeed += stats.accel;
        else if (keys['ArrowDown'] || keys['KeyS']) currentSpeed -= stats.accel * 3;
        else currentSpeed -= stats.friction;
        currentSpeed = Math.max(0, Math.min(stats.maxSpeed, currentSpeed));

        const speedFactor = (currentSpeed / stats.maxSpeed);
        if (keys['ArrowLeft'] || keys['KeyA']) {
            player.velocityX -= 0.85;
            player.rotation = Math.max(-0.35, player.rotation - 0.06);
        } else if (keys['ArrowRight'] || keys['KeyD']) {
            player.velocityX += 0.85;
            player.rotation = Math.min(0.35, player.rotation + 0.06);
        } else { player.velocityX *= 0.82; player.rotation *= 0.75; }

        player.x += player.velocityX * (0.4 + speedFactor * 0.6);
        player.velocityX *= 0.88;
        player.x = Math.max(ROAD_X + stats.width/2, Math.min(ROAD_X + ROAD_WIDTH - stats.width/2, player.x));
    } else {
        currentSpeed *= 0.95;
        if (currentSpeed < 0.1) gameOver();
    }

    score += currentSpeed * 0.15;
    worldY += currentSpeed;
    totalSpeedAccum += currentSpeed;
    if (currentSpeed > topSpeedReached) topSpeedReached = currentSpeed;

    const avgMPH = Math.floor((totalSpeedAccum / frame) * 12);

    if (gameMode === 'STORY') {
        const m = MISSIONS[currentMissionIdx];
        document.getElementById('hud-dist').innerText = Math.floor(score);
        document.getElementById('hud-avg').innerText = avgMPH;
        if (score >= m.goalDist) {
            if (avgMPH >= m.reqAvg) gameOver("MISSION SUCCESS!", `You escaped from ${m.name}!`);
            else gameOver("BUSTED!", "Your average speed was too low. The cops cornered you!");
        }
    }

    const isPoliceActive = (gameMode === 'STORY') || (gameMode === 'ARCADE' && arcadeType === 'POLICE');
    if (isPoliceActive && !policeCar && frame > 120) {
        policeCar = { x: player.x, y: CANVAS_HEIGHT + 100, speed: 0 };
    }
    if (policeCar) {
        const pTargetSpeed = currentSpeed + 1.2;
        policeCar.speed += (pTargetSpeed - policeCar.speed) * 0.03;
        policeCar.y -= (policeCar.speed - currentSpeed);
        policeCar.x += (player.x - policeCar.x) * 0.05;
        if (checkCollision(player, { ...policeCar, ...CAR_TYPES.SEDAN })) {
            spawnExplosion(player.x, player.y, player.color, currentSpeed);
            player.isCrashed = true;
            gameOver("BUSTED!", "The police took you down.");
        }
    }

    if (frame % Math.max(15, Math.floor(80 - currentSpeed * 3.5)) === 0) spawnObstacle();
    updateObstacles();
    updateRoadside();
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]; p.x += p.vx; p.y += p.vy + currentSpeed * 0.4; p.life--;
        if (p.life <= 0) particles.splice(i, 1);
    }

    document.getElementById('score').innerText = Math.floor(score);
    document.getElementById('speed').innerText = Math.floor(currentSpeed * 12);
    document.getElementById('time').innerText = (frame / 60).toFixed(1);
    document.getElementById('avg-speed').innerText = avgMPH;
}

function spawnObstacle() {
    const lanes = (gameMode === 'ARCADE' && arcadeType === 'TWO_WAY') ? 5 : 4;
    const laneW = ROAD_WIDTH / lanes;
    const lane = Math.floor(Math.random() * lanes);
    const x = ROAD_X + (lane * laneW) + laneW/2;
    let direction = 1, color = `hsl(${Math.random() * 360}, 50%, 45%)`, obsSpeed = 5 + Math.random() * 7;
    if (gameMode === 'ARCADE' && arcadeType === 'TWO_WAY' && lane < 2) { direction = -1; obsSpeed = 6 + Math.random() * 4; }
    const startY = (direction === 1 && obsSpeed > currentSpeed) ? CANVAS_HEIGHT + 100 : -150;
    obstacles.push({ x, y: startY, type: 'SEDAN', color, speed: obsSpeed, direction, lane, targetX: x, isCrashed: false, behaviorTimer: 0 });
}

function updateObstacles() {
    const lanes = (gameMode === 'ARCADE' && arcadeType === 'TWO_WAY') ? 5 : 4;
    const laneW = ROAD_WIDTH / lanes;
    for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        const oStats = CAR_TYPES[o.type];
        if (o.isCrashed) { o.y += currentSpeed; o.speed *= 0.9; }
        else {
            o.y += (o.direction === 1) ? (currentSpeed - o.speed) : (currentSpeed + o.speed);
            o.behaviorTimer++;
            o.x += (o.targetX - o.x) * 0.1;
            if (checkCollision(player, { ...o, ...oStats })) {
                spawnExplosion(o.x, o.y, o.color, 10);
                o.isCrashed = true; player.isCrashed = true;
            }
        }
        if (o.y > CANVAS_HEIGHT + 400 || o.y < -800) obstacles.splice(i, 1);
    }
}

function updateRoadside() {
    if (frame % 40 === 0) roadside.push({ x: (Math.random() < 0.5 ? 15 : 385), y: -50, size: 10 + Math.random() * 20 });
    for (let i = roadside.length - 1; i >= 0; i--) { roadside[i].y += currentSpeed; if (roadside[i].y > CANVAS_HEIGHT + 100) roadside.splice(i, 1); }
}

function checkCollision(p, o) {
    const pStats = CAR_TYPES[p.type || 'SEDAN'];
    const oStats = CAR_TYPES[o.type || 'SEDAN'];
    return Math.abs(p.x - o.x) < (pStats.width + oStats.width) / 2.3 && Math.abs(p.y - o.y) < (pStats.height + oStats.height) / 2.3;
}

function drawStickFigure(x, y) {
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Head
    ctx.arc(x, y - 12, 3, 0, Math.PI * 2);
    // Body
    ctx.moveTo(x, y - 9);
    ctx.lineTo(x, y - 4);
    // Legs
    const legW = Math.sin(Date.now() / 50) * 4;
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x - legW, y + 2);
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x + legW, y + 2);
    // Arms
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x - 5, y - 5);
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x + 5, y - 5);
    ctx.stroke();
}

function drawCar(x, y, type, color, rot, isPolice = false, isCrashed = false) {
    const stats = CAR_TYPES[type];
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot + (isCrashed ? Math.sin(frame*0.5)*0.1 : 0));
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-stats.width/2 + 4, -stats.height/2 + 4, stats.width, stats.height);
    ctx.fillStyle = isCrashed ? '#444' : color; ctx.fillRect(-stats.width/2, -stats.height/2, stats.width, stats.height);
    ctx.fillStyle = isCrashed ? '#222' : 'rgba(0,0,0,0.4)'; ctx.fillRect(-stats.width/2 + 4, -stats.height * 0.2, stats.width - 8, stats.height * 0.4);
    if (isPolice && !isCrashed) {
        const f = Math.floor(Date.now()/100)%2; ctx.fillStyle = f ? 'red' : 'blue'; ctx.fillRect(-stats.width/2, -2, stats.width, 8);
    }
    ctx.restore();
}

function draw() {
    ctx.save();
    if (screenShake > 0.1) ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
    ctx.fillStyle = '#1e3d1e'; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#222'; ctx.fillRect(ROAD_X, 0, ROAD_WIDTH, CANVAS_HEIGHT);

    ctx.fillStyle = '#fff';
    const lanes = (gameMode === 'ARCADE' && arcadeType === 'TWO_WAY') ? 5 : 4;
    const laneW = ROAD_WIDTH / lanes;
    const seg = 80, off = worldY % seg;
    for (let y = -off; y < CANVAS_HEIGHT; y += seg) {
        ctx.globalAlpha = 1.0; ctx.fillRect(ROAD_X, y, 4, 40); ctx.fillRect(ROAD_X + ROAD_WIDTH - 4, y, 4, 40);
        ctx.globalAlpha = 0.2;
        for (let l = 1; l < lanes; l++) {
            const lx = ROAD_X + (l * laneW);
            if (gameMode === 'ARCADE' && arcadeType === 'TWO_WAY' && l === 2) {
                ctx.fillStyle = '#fc0'; ctx.globalAlpha = 0.6; ctx.fillRect(lx - 2, -off, 4, CANVAS_HEIGHT + off); ctx.fillStyle = '#fff';
            } else ctx.fillRect(lx - 1, y, 2, 30);
        }
    }
    ctx.globalAlpha = 1.0;

    if (gameMode === 'STORY' && worldY < 1200) {
        const bankY = worldY + 380;
        if (bankY < CANVAS_HEIGHT + 300) {
            ctx.fillStyle = '#666'; ctx.fillRect(0, bankY - 200, 150, 200);
            ctx.fillStyle = '#444'; ctx.fillRect(10, bankY - 180, 130, 160);
            ctx.fillStyle = '#ffcc00'; ctx.font = 'bold 20px Arial'; ctx.fillText("$ BANK $", 20, bankY - 100);
        }
    }

    roadside.forEach(r => { ctx.fillStyle = '#0a1a0a'; ctx.beginPath(); ctx.arc(r.x, r.y, r.size, 0, Math.PI*2); ctx.fill(); });

    if (introActive) {
        crew.forEach(c => { if (!c.entered) drawStickFigure(c.x, c.y); });
    }

    particles.forEach(p => {
        ctx.globalAlpha = p.life / 30; ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
    });
    ctx.globalAlpha = 1.0;

    obstacles.forEach(o => drawCar(o.x, o.y, o.type, o.color, (o.direction === -1 ? Math.PI : 0), false, o.isCrashed));
    if (policeCar) drawCar(policeCar.x, policeCar.y, 'SEDAN', '#111', 0, true, false);

    if (policeCar && policeCar.y > player.y) {
        const distScale = Math.floor((policeCar.y - player.y) / 5);
        ctx.save();
        const indicatorX = Math.max(ROAD_X + 20, Math.min(ROAD_X + ROAD_WIDTH - 20, policeCar.x));
        const indicatorY = CANVAS_HEIGHT - 35;
        const flash = Math.floor(Date.now() / 200) % 2 === 0;
        ctx.fillStyle = flash ? '#ff0000' : '#880000';
        ctx.beginPath();
        ctx.moveTo(indicatorX, indicatorY + 15); ctx.lineTo(indicatorX - 12, indicatorY); ctx.lineTo(indicatorX + 12, indicatorY); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'white'; ctx.font = 'bold 12px Courier'; ctx.textAlign = 'center'; ctx.fillText(distScale + "m", indicatorX, indicatorY - 8);
        ctx.restore();
    }

    if (gameActive || !gameActive) drawCar(player.x, player.y, player.type, player.color, player.rotation, false, player.isCrashed);
    ctx.restore();
}

init();
