let modalEl = null;
let selectedId = 'm4';

function drawInteriorScene(canvas, unlocked, cash) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Dark Vice City gun-shop wall backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#160b29');
  bg.addColorStop(1, '#26143d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle pegboard grid on wall
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (let y = 16; y < h - 46; y += 12) {
    for (let x = 14; x < w - 14; x += 14) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Neon ceiling strip
  ctx.fillStyle = '#ff2a85';
  ctx.fillRect(16, 6, w - 32, 4);
  ctx.fillStyle = '#2ce8f5';
  ctx.fillRect(40, 13, w - 80, 2);

  // Weapon Wall Rack Slots (M4, KATANA, CLAW)
  const slots = [
    { id: 'm4', x: 18, y: 26, sw: 112, sh: 64, label: 'VICE M4', owned: unlocked.M4 },
    { id: 'katana', x: 142, y: 26, sw: 112, sh: 64, label: 'KATANA', owned: unlocked.KATANA },
    { id: 'claw', x: 266, y: 26, sw: 112, sh: 64, label: 'SPIDER CLAW', owned: unlocked.CLAW }
  ];

  for (const s of slots) {
    const active = selectedId === s.id;
    ctx.fillStyle = active ? 'rgba(44, 232, 245, 0.16)' : 'rgba(10, 5, 20, 0.55)';
    ctx.fillRect(s.x, s.y, s.sw, s.sh);
    ctx.strokeStyle = active ? '#2ce8f5' : s.owned ? '#4ade80' : 'rgba(255, 209, 102, 0.4)';
    ctx.lineWidth = active ? 2.5 : 1.5;
    ctx.strokeRect(s.x, s.y, s.sw, s.sh);

    // Draw realistic weapon silhouettes on the wall rack
    ctx.save();
    ctx.translate(s.x + s.sw * 0.5, s.y + s.sh * 0.44);
    if (s.id === 'm4') {
      // M4 Carbine silhouette
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-38, -4, 72, 6); // barrel + receiver
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-24, -6, 36, 10);
      ctx.fillRect(-44, -4, 16, 12); // stock
      ctx.fillRect(-6, 4, 8, 14); // curved mag
      ctx.fillRect(-18, 4, 6, 11); // grip
      ctx.fillStyle = '#2ce8f5';
      ctx.fillRect(-16, -11, 16, 4); // scope
    } else if (s.id === 'katana') {
      // Katana silhouette
      ctx.rotate(-0.18);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-20, -2, 58, 3.5); // blade
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-22, -6, 4, 11); // tsuba guard
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-40, -2.5, 18, 4.5); // hilt
    } else if (s.id === 'claw') {
      // Spider Claw silhouette
      ctx.fillStyle = '#334155';
      ctx.fillRect(-24, -8, 30, 16);
      ctx.fillStyle = '#ff2a85';
      ctx.beginPath();
      ctx.arc(8, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2ce8f5';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(12, -5); ctx.lineTo(30, -10);
      ctx.moveTo(12, 0); ctx.lineTo(34, 0);
      ctx.moveTo(12, 5); ctx.lineTo(30, 10);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = s.owned ? '#4ade80' : '#ffd166';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.owned ? `${s.label} • OWNED` : s.label, s.x + s.sw * 0.5, s.y + s.sh - 6);
  }

  // Shopkeeper silhouette behind counter
  ctx.fillStyle = '#1e1b2e';
  ctx.fillRect(w * 0.5 - 22, h - 54, 44, 24);
  ctx.fillStyle = '#d8a48f';
  ctx.beginPath();
  ctx.arc(w * 0.5, h - 62, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(w * 0.5 - 7, h - 65, 14, 4); // shades

  // Front Wooden & Glass Counter
  ctx.fillStyle = '#3b1d2a';
  ctx.fillRect(0, h - 36, w, 36);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, h - 38, w, 3);
  ctx.fillStyle = 'rgba(44, 232, 245, 0.25)';
  ctx.fillRect(24, h - 30, w - 48, 16);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CLERK: "Pick your hardware, pal."', 28, h - 18);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#4ade80';
  ctx.fillText(`CASH: $${cash}`, w - 28, h - 18);
}

/**
 * Lazy-loaded Ammu-Vice Shop Interior UI module.
 * Loaded via dynamic import('./ShopUI.js') ONLY when the player steps inside a shop circle.
 */
export function openShopModal(shop, engine, onInventoryChange) {
  if (!modalEl) {
    modalEl = document.createElement('div');
    modalEl.id = 'shop-modal';
    modalEl.className = 'shop-modal';
    modalEl.innerHTML = `
      <div class="shop-card">
        <div class="shop-header">
          <div>
            <div id="shop-title" class="shop-title">AMMU-VICE</div>
            <div class="shop-sub">INSIDE SHOP &bull; WEAPON RACK</div>
          </div>
          <div id="shop-cash" class="shop-cash">$0</div>
        </div>
        <canvas id="shop-interior-canvas" class="shop-interior-canvas" width="396" height="148"></canvas>
        <div class="shop-items">
          <button id="buy-m4" class="shop-item" type="button">
            <div><strong>VICE M4</strong><small>100 Bullets + Tactical Scope</small></div>
            <span class="shop-price">$450</span>
          </button>
          <button id="buy-ammo" class="shop-item" type="button">
            <div><strong>M4 BULLETS (+50)</strong><small>Refill Vice M4 Ammo</small></div>
            <span class="shop-price">$120</span>
          </button>
          <button id="buy-katana" class="shop-item" type="button">
            <div><strong>KATANA</strong><small>2x Range &bull; 1-Shot Kill</small></div>
            <span class="shop-price">$300</span>
          </button>
          <button id="buy-claw" class="shop-item" type="button">
            <div><strong>SPIDER CLAW</strong><small>Pull Cars/NPCs &bull; Web Swing</small></div>
            <span class="shop-price">$350</span>
          </button>
          <button id="buy-susanoo" class="shop-item" type="button">
            <div><strong>SASUKE SUSANOO</strong><small>30s Ultimate &bull; 90% Armor &bull; 50m Slash</small></div>
            <span class="shop-price">$1500</span>
          </button>
          <button id="buy-medkit" class="shop-item" type="button">
            <div><strong>MEDKIT (+50 HP)</strong><small>Restore Health</small></div>
            <span class="shop-price">$80</span>
          </button>
        </div>
        <button id="shop-close" class="shop-close-btn" type="button">EXIT SHOP</button>
      </div>
    `;
    document.body.appendChild(modalEl);

    modalEl.querySelector('#shop-close').addEventListener('click', () => {
      modalEl.classList.add('hidden');
    });

    const wireFocus = (btn, id) => {
      btn.addEventListener('mouseenter', () => {
        selectedId = id;
        drawInteriorScene(modalEl.querySelector('#shop-interior-canvas'), engine.weapons.unlocked, engine.player.cash);
      });
    };

    const m4Btn = modalEl.querySelector('#buy-m4');
    const ammoBtn = modalEl.querySelector('#buy-ammo');
    const katanaBtn = modalEl.querySelector('#buy-katana');
    const clawBtn = modalEl.querySelector('#buy-claw');
    const susanooBtn = modalEl.querySelector('#buy-susanoo');
    const medBtn = modalEl.querySelector('#buy-medkit');

    wireFocus(m4Btn, 'm4');
    wireFocus(katanaBtn, 'katana');
    wireFocus(clawBtn, 'claw');

    m4Btn.addEventListener('click', () => {
      selectedId = 'm4';
      if (!engine.weapons.unlocked.M4 && engine.player.spendCash(450)) {
        engine.weapons.unlockM4(100);
        engine.selectWeapon('M4');
        if (onInventoryChange) onInventoryChange();
        engine.showToast('VICE M4 EQUIPPED (100 BULLETS)');
      }
      refresh();
    });

    ammoBtn.addEventListener('click', () => {
      selectedId = 'm4';
      if (engine.weapons.unlocked.M4 && engine.player.spendCash(120)) {
        engine.weapons.addM4Ammo(50);
        if (onInventoryChange) onInventoryChange();
        engine.showToast('M4 AMMO REFILLED!');
      }
      refresh();
    });

    katanaBtn.addEventListener('click', () => {
      selectedId = 'katana';
      if (!engine.weapons.unlocked.KATANA && engine.player.spendCash(300)) {
        engine.weapons.unlockKatana();
        engine.selectWeapon('KATANA');
        if (onInventoryChange) onInventoryChange();
        engine.showToast('KATANA EQUIPPED!');
      }
      refresh();
    });

    clawBtn.addEventListener('click', () => {
      selectedId = 'claw';
      if (!engine.weapons.unlocked.CLAW && engine.player.spendCash(350)) {
        engine.weapons.unlockClaw();
        engine.selectWeapon('CLAW');
        if (onInventoryChange) onInventoryChange();
        engine.showToast('SPIDER CLAW EQUIPPED!');
      }
      refresh();
    });

    susanooBtn.addEventListener('click', () => {
      if (engine.susanoo && !engine.susanoo.unlocked && engine.player.spendCash(1500)) {
        engine.susanoo.unlocked = true;
        engine.showToast('SASUKE SUSANOO UNLOCKED!');
      }
      refresh();
    });

    medBtn.addEventListener('click', () => {
      if (engine.player.hp < 100 && engine.player.spendCash(80)) {
        engine.player.hp = Math.min(100, engine.player.hp + 50);
        engine.showToast('HEALTH +50');
      }
      refresh();
    });
  }

  function refresh() {
    modalEl.querySelector('#shop-title').textContent = shop?.name || 'AMMU-VICE';
    modalEl.querySelector('#shop-cash').textContent = `$${engine.player.cash}`;
    modalEl.querySelector('#buy-m4').disabled = engine.weapons.unlocked.M4 || engine.player.cash < 450;
    modalEl.querySelector('#buy-ammo').disabled = !engine.weapons.unlocked.M4 || engine.weapons.m4Ammo >= 100 || engine.player.cash < 120;
    modalEl.querySelector('#buy-katana').disabled = engine.weapons.unlocked.KATANA || engine.player.cash < 300;
    modalEl.querySelector('#buy-claw').disabled = engine.weapons.unlocked.CLAW || engine.player.cash < 350;
    modalEl.querySelector('#buy-susanoo').disabled = (engine.susanoo && engine.susanoo.unlocked) || engine.player.cash < 1500;
    modalEl.querySelector('#buy-medkit').disabled = engine.player.hp >= 100 || engine.player.cash < 80;
    drawInteriorScene(modalEl.querySelector('#shop-interior-canvas'), engine.weapons.unlocked, engine.player.cash);
  }

  refresh();
  modalEl.classList.remove('hidden');
}
