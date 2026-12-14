import {
  ContactDetails,
  EXACT_SCREEN_TEXT,
  VIDEO_COLORS,
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  getCalloutStates,
  springPop,
} from './timeline';

export const LOGICAL_WIDTH = 1080;
export const LOGICAL_HEIGHT = 1920;

export interface RenderFrameInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  time: number;
  videoEl: HTMLVideoElement | null;
  contact: ContactDetails;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBackdrop(ctx: CanvasRenderingContext2D, time: number): void {
  // Base deep green gradient (#0B4A35 -> #063223)
  const bg = ctx.createLinearGradient(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  bg.addColorStop(0, VIDEO_COLORS.deepGreen);
  bg.addColorStop(0.55, '#093E2C');
  bg.addColorStop(1, VIDEO_COLORS.deepGreenDark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Subtle ambient radial glow
  const glowX = LOGICAL_WIDTH * 0.5 + Math.sin(time * 0.4) * 60;
  const glowY = LOGICAL_HEIGHT * 0.42 + Math.cos(time * 0.35) * 45;
  const radial = ctx.createRadialGradient(glowX, glowY, 60, glowX, glowY, 760);
  radial.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
  radial.addColorStop(0.5, 'rgba(245, 197, 66, 0.05)');
  radial.addColorStop(1, 'rgba(6, 50, 35, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Clean subtle geometric dot grid
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  const step = 90;
  for (let gx = 45; gx < LOGICAL_WIDTH; gx += step) {
    for (let gy = 60; gy < LOGICAL_HEIGHT; gy += step) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawClockIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Soft shadow disc
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.arc(0, 10, radius, 0, Math.PI * 2);
  ctx.fill();

  // Outer warm yellow ring
  ctx.fillStyle = VIDEO_COLORS.warmYellow;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Inner white clock face
  ctx.fillStyle = VIDEO_COLORS.white;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
  ctx.fill();

  // Tick marks
  ctx.strokeStyle = VIDEO_COLORS.deepGreen;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.58, Math.sin(a) * radius * 0.58);
    ctx.lineTo(Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72);
    ctx.stroke();
  }

  // Animated hands
  const minAngle = time * 1.4 - Math.PI / 2;
  const hourAngle = time * 0.35 - Math.PI / 4;

  ctx.strokeStyle = VIDEO_COLORS.deepGreen;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(hourAngle) * radius * 0.4, Math.sin(hourAngle) * radius * 0.4);
  ctx.stroke();

  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(minAngle) * radius * 0.62, Math.sin(minAngle) * radius * 0.62);
  ctx.stroke();

  ctx.fillStyle = VIDEO_COLORS.deepGreen;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDeliveryTruckIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Badge backing circle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 197, 66, 0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const bounce = Math.sin(time * 8) * 2.2;
  ctx.translate(0, bounce);

  // Speed lines
  ctx.strokeStyle = VIDEO_COLORS.warmYellow;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const lineShift = (time * 30) % 14;
  ctx.beginPath();
  ctx.moveTo(-58 - lineShift * 0.3, -12);
  ctx.lineTo(-42 - lineShift * 0.3, -12);
  ctx.moveTo(-64 - lineShift * 0.2, 4);
  ctx.lineTo(-45 - lineShift * 0.2, 4);
  ctx.stroke();

  // Cargo box
  ctx.fillStyle = VIDEO_COLORS.white;
  roundRectPath(ctx, -38, -24, 48, 36, 6);
  ctx.fill();

  // Warm yellow stripe on truck
  ctx.fillStyle = VIDEO_COLORS.warmYellow;
  ctx.fillRect(-38, -8, 48, 7);

  // Cab
  ctx.fillStyle = '#E2F5ED';
  ctx.beginPath();
  ctx.moveTo(12, -14);
  ctx.lineTo(32, -14);
  ctx.lineTo(42, 0);
  ctx.lineTo(42, 12);
  ctx.lineTo(12, 12);
  ctx.closePath();
  ctx.fill();

  // Cab window
  ctx.fillStyle = VIDEO_COLORS.deepGreen;
  ctx.beginPath();
  ctx.moveTo(17, -9);
  ctx.lineTo(29, -9);
  ctx.lineTo(36, 0);
  ctx.lineTo(17, 0);
  ctx.closePath();
  ctx.fill();

  // Wheels
  for (const wx of [-20, 26]) {
    ctx.fillStyle = VIDEO_COLORS.deepGreenDark;
    ctx.beginPath();
    ctx.arc(wx, 15, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = VIDEO_COLORS.warmYellow;
    ctx.beginPath();
    ctx.arc(wx, 15, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawConfusedCustomer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  time: number,
  chatbotAppeared: boolean,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  const sway = Math.sin(time * 2.2) * 0.04;
  ctx.rotate(sway);

  // Shoulders / torso
  ctx.fillStyle = VIDEO_COLORS.warmYellow;
  roundRectPath(ctx, -78, 48, 156, 130, 52);
  ctx.fill();

  // Shirt collar detail
  ctx.fillStyle = VIDEO_COLORS.white;
  ctx.beginPath();
  ctx.moveTo(-26, 48);
  ctx.lineTo(0, 78);
  ctx.lineTo(26, 48);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.fillStyle = '#FCD9B6';
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = '#132A20';
  ctx.beginPath();
  ctx.arc(0, -14, 57, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(36, -34, 0, -24);
  ctx.quadraticCurveTo(-36, -34, -56, -10);
  ctx.fill();

  // Facial expression: confused brows before chatbot, relieved smile after
  ctx.strokeStyle = '#132A20';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.fillStyle = '#132A20';

  // Eyes looking toward the grocery card on the right
  ctx.beginPath();
  ctx.arc(14, -4, 4.5, 0, Math.PI * 2);
  ctx.arc(-14, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();

  if (!chatbotAppeared) {
    // Furrowed brows
    ctx.beginPath();
    ctx.moveTo(-24, -18);
    ctx.lineTo(-6, -13);
    ctx.moveTo(6, -15);
    ctx.lineTo(24, -20);
    ctx.stroke();

    // Wavy uncertain mouth
    ctx.beginPath();
    ctx.moveTo(-12, 22);
    ctx.quadraticCurveTo(-4, 17, 0, 22);
    ctx.quadraticCurveTo(4, 27, 14, 21);
    ctx.stroke();

    // Hand scratching head
    const handBob = Math.sin(time * 5.2) * 5;
    ctx.save();
    ctx.translate(-54, -28 + handBob);
    ctx.fillStyle = '#FCD9B6';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Floating question marks
    const q1 = Math.sin(time * 3.5) * 8;
    const q2 = Math.cos(time * 3.1) * 7;
    ctx.font = '700 48px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = VIDEO_COLORS.warmYellow;
    ctx.textAlign = 'center';
    ctx.fillText('?', -66, -72 + q1);
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('?', 58, -76 + q2);
  } else {
    // Relieved eyebrows & happy smile
    ctx.beginPath();
    ctx.moveTo(-24, -18);
    ctx.quadraticCurveTo(-15, -24, -6, -18);
    ctx.moveTo(6, -18);
    ctx.quadraticCurveTo(15, -24, 24, -18);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 16, 15, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();
}

function drawScene1(
  ctx: CanvasRenderingContext2D,
  time: number,
  fadeOut: number,
): void {
  ctx.save();
  ctx.globalAlpha = 1 - fadeOut;
  const enter = easeOutCubic(clamp01(time / 0.65));

  // Floating clock (top left) & delivery truck (top right)
  const clockX = 215 + Math.sin(time * 1.1) * 18;
  const clockY = 340 + Math.cos(time * 1.4) * 22;
  ctx.save();
  ctx.translate(clockX, clockY);
  const clockScale = springPop(clamp01((time - 0.35) / 0.5));
  ctx.scale(clockScale, clockScale);
  drawClockIcon(ctx, 0, 0, 74, time);
  ctx.restore();

  const truckX = 855 + Math.cos(time * 1.2) * 20;
  const truckY = 385 + Math.sin(time * 1.5) * 24;
  const truckScale = springPop(clamp01((time - 0.65) / 0.5));
  drawDeliveryTruckIcon(ctx, truckX, truckY, truckScale * 1.05, time);

  // Long scrolling grocery website card in center-right
  const cardX = 335;
  const cardY = 470 + (1 - enter) * 120;
  const cardW = 590;
  const cardH = 880;

  ctx.save();
  // Card shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  roundRectPath(ctx, cardX + 12, cardY + 22, cardW, cardH, 38);
  ctx.fill();

  // Card body
  ctx.fillStyle = VIDEO_COLORS.white;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 38);
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 38);
  ctx.clip();

  // Website top green bar
  ctx.fillStyle = VIDEO_COLORS.deepGreen;
  ctx.fillRect(cardX, cardY, cardW, 92);

  // Brand dots & search bar inside website mockup
  ctx.fillStyle = VIDEO_COLORS.white;
  roundRectPath(ctx, cardX + 28, cardY + 24, 150, 44, 12);
  ctx.fill();
  ctx.fillStyle = VIDEO_COLORS.deepGreen;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Grocery', cardX + 103, cardY + 53);

  // Search bar
  ctx.fillStyle = '#F1F5F3';
  roundRectPath(ctx, cardX + 28, cardY + 112, cardW - 56, 62, 16);
  ctx.fill();
  ctx.strokeStyle = '#D1DFD8';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Animated search magnifier scanning inside search bar
  const scanX = cardX + 74 + Math.sin(time * 3.1) * 14;
  const scanY = cardY + 143 + Math.cos(time * 3.1) * 3;
  ctx.strokeStyle = VIDEO_COLORS.deepGreen;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(scanX, scanY, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(scanX + 9, scanY + 9);
  ctx.lineTo(scanX + 19, scanY + 19);
  ctx.stroke();

  // Search placeholder lines
  ctx.fillStyle = '#9CB5AA';
  roundRectPath(ctx, cardX + 115, cardY + 135, 250, 14, 7);
  ctx.fill();

  // Endless scrolling product grid inside the website mockup
  const scrollOffset = (time * 165) % 440;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX + 20, cardY + 190, cardW - 40, cardH - 210);
  ctx.clip();

  const itemColors = ['#DCFCE7', '#FEF3C7', '#E0F2FE', '#FCE7F3', '#EDE9FE', '#ECFDF5'];
  for (let row = -1; row < 5; row++) {
    for (let col = 0; col < 2; col++) {
      const ix = cardX + 32 + col * 272;
      const iy = cardY + 204 + row * 220 - scrollOffset;
      const idx = Math.abs(row * 2 + col) % itemColors.length;

      ctx.fillStyle = '#F8FAF9';
      roundRectPath(ctx, ix, iy, 250, 198, 22);
      ctx.fill();
      ctx.strokeStyle = '#E5EDE9';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Product image placeholder block (abstract grocery shape)
      ctx.fillStyle = itemColors[idx];
      roundRectPath(ctx, ix + 16, iy + 16, 218, 96, 14);
      ctx.fill();

      // Abstract produce icon inside tile
      ctx.fillStyle = VIDEO_COLORS.deepGreenMid;
      ctx.beginPath();
      ctx.arc(ix + 125, iy + 64, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = VIDEO_COLORS.warmYellow;
      ctx.beginPath();
      ctx.arc(ix + 137, iy + 54, 10, 0, Math.PI * 2);
      ctx.fill();

      // Text skeleton bars
      ctx.fillStyle = '#CBD9D2';
      roundRectPath(ctx, ix + 18, iy + 128, 175, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#E2ECE7';
      roundRectPath(ctx, ix + 18, iy + 152, 110, 12, 6);
      ctx.fill();

      // Plus button
      ctx.fillStyle = VIDEO_COLORS.deepGreen;
      ctx.beginPath();
      ctx.arc(ix + 212, iy + 162, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = VIDEO_COLORS.white;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ix + 205, iy + 162);
      ctx.lineTo(ix + 219, iy + 162);
      ctx.moveTo(ix + 212, iy + 155);
      ctx.lineTo(ix + 212, iy + 169);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Scrollbar thumb indicator on right edge
  const thumbY = cardY + 210 + ((time * 95) % 420);
  ctx.fillStyle = 'rgba(11, 74, 53, 0.35)';
  roundRectPath(ctx, cardX + cardW - 18, thumbY, 8, 90, 4);
  ctx.fill();

  ctx.restore(); // end card clip

  // Animated Chatbot icon pops up at ~6.1s!
  const chatPop = springPop(clamp01((time - 6.1) / 0.55));
  if (chatPop > 0.01) {
    const botX = cardX + cardW - 84;
    const botY = cardY + cardH - 84;

    // Expanding ripple ring
    const ripple = clamp01((time - 6.1) / 1.1);
    if (ripple < 1) {
      ctx.strokeStyle = `rgba(245, 197, 66, ${(1 - ripple) * 0.9})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(botX, botY, 56 + ripple * 76, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(botX, botY);
    ctx.scale(chatPop, chatPop);

    // Glow behind chatbot button
    ctx.fillStyle = 'rgba(16, 185, 129, 0.32)';
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    // Chatbot circular badge
    ctx.fillStyle = VIDEO_COLORS.deepGreen;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = VIDEO_COLORS.warmYellow;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Speech bubble + bot eyes
    ctx.fillStyle = VIDEO_COLORS.white;
    roundRectPath(ctx, -28, -22, 56, 40, 14);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-12, 16);
    ctx.lineTo(-22, 28);
    ctx.lineTo(2, 16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = VIDEO_COLORS.deepGreen;
    ctx.beginPath();
    ctx.arc(-11, -3, 5, 0, Math.PI * 2);
    ctx.arc(11, -3, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  ctx.restore(); // end website card

  // Confused customer anchored at bottom-left overlapping foreground
  const custEnter = easeOutCubic(clamp01(time / 0.7));
  drawConfusedCustomer(
    ctx,
    240 - (1 - custEnter) * 140,
    1335,
    time,
    time >= 6.4,
  );

  ctx.restore();
}

function drawPhoneWithContent(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  scale: number,
  glowStrength: number,
  videoEl: HTMLVideoElement | null,
  showPlaceholderPreview: boolean,
): { screenX: number; screenY: number; screenW: number; screenH: number } {
  const screenW = 642;
  const screenH = 1318;
  const bezelPad = 22;
  const phoneW = screenW + bezelPad * 2;
  const phoneH = screenH + bezelPad * 2;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);

  // Glowing green halo around phone
  if (glowStrength > 0.01) {
    const halo = ctx.createRadialGradient(0, 0, 180, 0, 0, 680);
    halo.addColorStop(0, `rgba(16, 185, 129, ${0.42 * glowStrength})`);
    halo.addColorStop(0.55, `rgba(11, 74, 53, ${0.28 * glowStrength})`);
    halo.addColorStop(1, 'rgba(11, 74, 53, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 680, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft elevation shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  roundRectPath(ctx, -phoneW / 2 + 12, -phoneH / 2 + 24, phoneW, phoneH, 68);
  ctx.fill();

  // Phone outer chassis
  ctx.fillStyle = '#0F251C';
  roundRectPath(ctx, -phoneW / 2, -phoneH / 2, phoneW, phoneH, 66);
  ctx.fill();

  // Crisp glowing rim border
  ctx.strokeStyle =
    glowStrength > 0.3
      ? `rgba(52, 211, 153, ${0.55 + glowStrength * 0.35})`
      : 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Clipped phone screen viewport
  ctx.save();
  roundRectPath(ctx, -screenW / 2, -screenH / 2, screenW, screenH, 46);
  ctx.clip();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-screenW / 2, -screenH / 2, screenW, screenH);

  if (videoEl && videoEl.readyState >= 2) {
    // Draw reference recording unchanged inside the exact 642:1318 screen viewport
    ctx.drawImage(videoEl, -screenW / 2, -screenH / 2, screenW, screenH);
  } else if (showPlaceholderPreview) {
    // Clean initial frame matching Avado Grocery AI while video buffers
    ctx.fillStyle = '#F7FAF8';
    ctx.fillRect(-screenW / 2, -screenH / 2, screenW, screenH);
    ctx.fillStyle = VIDEO_COLORS.deepGreen;
    ctx.fillRect(-screenW / 2, -screenH / 2 + 70, screenW, 84);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Avado AI Assistant', 0, -screenH / 2 + 122);
  }

  ctx.restore(); // end screen clip
  ctx.restore();

  return {
    screenX: centerX - (screenW * scale) / 2,
    screenY: centerY - (screenH * scale) / 2,
    screenW: screenW * scale,
    screenH: screenH * scale,
  };
}

function drawCalloutTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  boxX: number,
  boxY: number,
  targetX: number,
  targetY: number,
  progress: number,
  accent: 'yellow' | 'green',
): void {
  if (progress <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp01(progress);

  // Connector line + target pulse dot
  const lineEndX = boxX + (targetX > boxX ? 280 : 0);
  const lineEndY = boxY + 42;

  ctx.strokeStyle = VIDEO_COLORS.warmYellow;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(lineEndX, lineEndY);
  ctx.lineTo((lineEndX + targetX) * 0.5, targetY);
  ctx.lineTo(targetX, targetY);
  ctx.stroke();

  ctx.fillStyle = VIDEO_COLORS.warmYellow;
  ctx.beginPath();
  ctx.arc(targetX, targetY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = VIDEO_COLORS.white;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Animated pop badge
  const w = 290;
  const h = 84;
  ctx.translate(boxX + w / 2, boxY + h / 2);
  const s = 0.75 + 0.25 * progress;
  ctx.scale(s, s);
  ctx.translate(-w / 2, -h / 2);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  roundRectPath(ctx, 4, 10, w, h, 20);
  ctx.fill();

  ctx.fillStyle =
    accent === 'yellow' ? VIDEO_COLORS.warmYellow : VIDEO_COLORS.white;
  roundRectPath(ctx, 0, 0, w, h, 20);
  ctx.fill();

  ctx.strokeStyle =
    accent === 'yellow' ? VIDEO_COLORS.white : VIDEO_COLORS.warmYellow;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = VIDEO_COLORS.deepGreenDark;
  ctx.font = '700 34px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);

  ctx.restore();
}

function drawScene2And3(
  ctx: CanvasRenderingContext2D,
  time: number,
  videoEl: HTMLVideoElement | null,
): void {
  // Scene 2: 9.0 -> 11.0 (slide in at center, glowing green)
  // Scene 3: 11.0 -> 28.0 (reference clip + callouts)
  // Scene 4 start: 28.0 -> 28.55 (phone shrinks away)
  let scale = 1;
  let offsetY = 0;
  let glow = 1;

  if (time < 11.0) {
    const enter = easeOutCubic(clamp01((time - 9.0) / 0.75));
    offsetY = (1 - enter) * 620;
    scale = 0.88 + enter * 0.12;
    glow = 0.65 + 0.35 * Math.sin((time - 9.0) * 4);
  } else if (time < 28.0) {
    scale = 1;
    offsetY = 0;
    glow = 0.35;
  } else {
    // Shrink away at start of Scene 4
    const shrink = easeInOutCubic(clamp01((time - 28.0) / 0.55));
    scale = 1 - shrink;
    offsetY = -shrink * 120;
    glow = 0.2 * (1 - shrink);
  }

  if (scale <= 0.01) return;

  const phoneCenterY = LOGICAL_HEIGHT * 0.5 + offsetY;
  const rect = drawPhoneWithContent(
    ctx,
    LOGICAL_WIDTH * 0.5,
    phoneCenterY,
    scale,
    glow,
    videoEl,
    true,
  );

  // Scene 3 Callouts
  if (time >= 11.0 && time < 28.0) {
    const callouts = getCalloutStates(time);

    if (callouts.liveCatalogVisible) {
      drawCalloutTag(
        ctx,
        EXACT_SCREEN_TEXT.calloutCatalog,
        66,
        rect.screenY + 465,
        rect.screenX + 115,
        rect.screenY + 655,
        callouts.liveCatalogProgress,
        'yellow',
      );
    }

    if (callouts.priceStockVisible) {
      drawCalloutTag(
        ctx,
        EXACT_SCREEN_TEXT.calloutPriceStock,
        718,
        rect.screenY + 690,
        rect.screenX + 165,
        rect.screenY + 995,
        callouts.priceStockProgress,
        'green',
      );
    }
  }
}

function drawFeatureCardShell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pop: number,
  highlight = false,
): void {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(pop, pop);
  ctx.translate(-w / 2, -h / 2);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  roundRectPath(ctx, 6, 12, w, h, 34);
  ctx.fill();

  ctx.fillStyle = highlight ? '#0D5940' : 'rgba(255, 255, 255, 0.96)';
  roundRectPath(ctx, 0, 0, w, h, 34);
  ctx.fill();

  ctx.strokeStyle = highlight
    ? VIDEO_COLORS.warmYellow
    : 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

function drawNodeLogo(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  // Hexagon
  ctx.fillStyle = '#3C873A';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const px = Math.cos(angle) * 52;
    const py = Math.sin(angle) * 52;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = VIDEO_COLORS.white;
  ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JS', 0, 2);
  ctx.restore();
}

function drawReactLogo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#0EA5E9';
  ctx.lineWidth = 4.5;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((Math.PI / 3) * i + time * 0.6);
    ctx.beginPath();
    ctx.ellipse(0, 0, 48, 18, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#0EA5E9';
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFreeRibbon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = VIDEO_COLORS.warmYellow;
  roundRectPath(ctx, -64, -22, 128, 44, 14);
  ctx.fill();
  ctx.fillStyle = VIDEO_COLORS.deepGreenDark;
  ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(EXACT_SCREEN_TEXT.freeBadge, 0, 1);
  ctx.restore();
}

function drawScene4(ctx: CanvasRenderingContext2D, time: number): void {
  const local = time - 28.0;
  const fadeOut = time > 35.5 ? easeInOutCubic(clamp01((time - 35.5) / 0.5)) : 0;

  ctx.save();
  ctx.globalAlpha = 1 - fadeOut;

  // Staggered arrival of the 5 feature modules
  const pBot = springPop(clamp01((local - 0.35) / 0.55));
  const pWeb = springPop(clamp01((local - 1.35) / 0.55));
  const pStack = springPop(clamp01((local - 2.6) / 0.55));
  const pDom = springPop(clamp01((local - 4.35) / 0.55));
  const pHost = springPop(clamp01((local - 5.45) / 0.55));

  // Row 1 (2 cards): AI Chatbot & Professional Website
  if (pBot > 0.01) {
    const x = 110;
    const y = 320;
    drawFeatureCardShell(ctx, x, y, 405, 360, pBot);
    ctx.save();
    ctx.globalAlpha *= clamp01(pBot);
    ctx.translate(x + 202, y + 148);
    ctx.fillStyle = VIDEO_COLORS.deepGreen;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = VIDEO_COLORS.white;
    roundRectPath(ctx, -34, -26, 68, 46, 16);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-12, 18);
    ctx.lineTo(-24, 34);
    ctx.lineTo(4, 18);
    ctx.fill();
    ctx.fillStyle = VIDEO_COLORS.deepGreen;
    ctx.beginPath();
    ctx.arc(-13, -3, 6, 0, Math.PI * 2);
    ctx.arc(13, -3, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = VIDEO_COLORS.deepGreenDark;
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AI Chatbot', 0, 126);
    ctx.restore();
  }

  if (pWeb > 0.01) {
    const x = 565;
    const y = 320;
    drawFeatureCardShell(ctx, x, y, 405, 360, pWeb);
    ctx.save();
    ctx.globalAlpha *= clamp01(pWeb);
    ctx.translate(x + 202, y + 148);
    // Browser window icon
    ctx.fillStyle = '#E6F2ED';
    roundRectPath(ctx, -78, -58, 156, 114, 18);
    ctx.fill();
    ctx.strokeStyle = VIDEO_COLORS.deepGreen;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = VIDEO_COLORS.deepGreen;
    ctx.fillRect(-78, -58, 156, 30);
    ctx.fillStyle = VIDEO_COLORS.warmYellow;
    roundRectPath(ctx, -58, -12, 54, 48, 8);
    ctx.fill();
    ctx.fillStyle = VIDEO_COLORS.deepGreenMid;
    roundRectPath(ctx, 8, -12, 50, 18, 6);
    ctx.fill();
    roundRectPath(ctx, 8, 16, 50, 18, 6);
    ctx.fill();
    ctx.fillStyle = VIDEO_COLORS.deepGreenDark;
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Website', 0, 126);
    ctx.restore();
  }

  // Row 2 (Wide marquee card): Node.js + React with speed/lightning effect
  if (pStack > 0.01) {
    const x = 110;
    const y = 735;
    drawFeatureCardShell(ctx, x, y, 860, 360, pStack, true);
    ctx.save();
    ctx.globalAlpha *= clamp01(pStack);

    // Animated speed streaks
    const streakOffset = (time * 380) % 240;
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.35)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const sy = y + 85 + i * 64;
      const sx = x + 60 + ((streakOffset + i * 95) % 620);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 88, sy);
      ctx.stroke();
    }

    drawNodeLogo(ctx, x + 230, y + 148);
    ctx.fillStyle = VIDEO_COLORS.white;
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Node.js', x + 230, y + 250);

    // Center lightning bolt
    const boltPulse = 1 + Math.sin(time * 10) * 0.08;
    ctx.save();
    ctx.translate(x + 430, y + 150);
    ctx.scale(boltPulse, boltPulse);
    ctx.fillStyle = VIDEO_COLORS.warmYellow;
    ctx.beginPath();
    ctx.moveTo(14, -56);
    ctx.lineTo(-26, 6);
    ctx.lineTo(2, 6);
    ctx.lineTo(-14, 58);
    ctx.lineTo(28, -6);
    ctx.lineTo(0, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawReactLogo(ctx, x + 630, y + 148, time);
    ctx.fillStyle = VIDEO_COLORS.white;
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('React', x + 630, y + 250);

    ctx.restore();
  }

  // Row 3 (2 cards): ".com" FREE + Hosting Server FREE
  if (pDom > 0.01) {
    const x = 110;
    const y = 1150;
    drawFeatureCardShell(ctx, x, y, 405, 360, pDom);
    ctx.save();
    ctx.globalAlpha *= clamp01(pDom);
    ctx.translate(x + 202, y + 135);
    ctx.fillStyle = VIDEO_COLORS.deepGreen;
    roundRectPath(ctx, -108, -56, 216, 112, 24);
    ctx.fill();
    ctx.fillStyle = VIDEO_COLORS.white;
    ctx.font = '800 56px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(EXACT_SCREEN_TEXT.domainBadge, 0, 2);
    drawFreeRibbon(ctx, 0, 128);
    ctx.restore();
  }

  if (pHost > 0.01) {
    const x = 565;
    const y = 1150;
    drawFeatureCardShell(ctx, x, y, 405, 360, pHost);
    ctx.save();
    ctx.globalAlpha *= clamp01(pHost);
    ctx.translate(x + 202, y + 135);
    // Server rack layers
    for (let r = -1; r <= 1; r++) {
      const ry = r * 42 - 16;
      ctx.fillStyle = VIDEO_COLORS.deepGreen;
      roundRectPath(ctx, -78, ry, 156, 32, 8);
      ctx.fill();
      ctx.fillStyle = VIDEO_COLORS.warmYellow;
      ctx.beginPath();
      ctx.arc(-54, ry + 16, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34D399';
      roundRectPath(ctx, -34, ry + 12, 92, 8, 4);
      ctx.fill();
    }
    drawFreeRibbon(ctx, 0, 128);
    ctx.restore();
  }

  ctx.restore();
}

function drawAvadoLogoMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Geometric rounded emerald square emblem
  ctx.fillStyle = VIDEO_COLORS.white;
  roundRectPath(ctx, -58, -58, 116, 116, 28);
  ctx.fill();

  // Stylized geometric 'A' + upward growth spark
  ctx.fillStyle = VIDEO_COLORS.deepGreen;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(34, 34);
  ctx.lineTo(14, 34);
  ctx.lineTo(0, 4);
  ctx.lineTo(-14, 34);
  ctx.lineTo(-34, 34);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = VIDEO_COLORS.warmYellow;
  ctx.beginPath();
  ctx.arc(0, 22, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawScene5(
  ctx: CanvasRenderingContext2D,
  time: number,
  contact: ContactDetails,
): void {
  const local = time - 36.0;

  // Phase A (0..1.4s): Rising growth chart animation at top/center
  const chartEnter = easeOutCubic(clamp01(local / 1.1));
  const bars = [0.28, 0.45, 0.64, 0.85, 1.0];
  const chartBaseY = 635;
  const barW = 72;
  const gap = 36;
  const startX = LOGICAL_WIDTH / 2 - (bars.length * barW + (bars.length - 1) * gap) / 2;

  ctx.save();
  for (let i = 0; i < bars.length; i++) {
    const barProg = easeOutCubic(clamp01((local - i * 0.12) / 0.65));
    const maxH = 260 * bars[i];
    const h = maxH * barProg;
    const bx = startX + i * (barW + gap);
    const by = chartBaseY - h;

    ctx.fillStyle =
      i === bars.length - 1
        ? VIDEO_COLORS.warmYellow
        : 'rgba(255, 255, 255, 0.25)';
    roundRectPath(ctx, bx, by, barW, h, 14);
    ctx.fill();
  }

  // Trend arrow line above bars
  if (chartEnter > 0.05) {
    ctx.strokeStyle = VIDEO_COLORS.warmYellow;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(startX + 20, chartBaseY - 90);
    ctx.lineTo(
      startX + 20 + (480 * chartEnter),
      chartBaseY - 90 - 220 * chartEnter,
    );
    ctx.stroke();

    if (chartEnter > 0.75) {
      const tipX = startX + 20 + 480 * chartEnter;
      const tipY = chartBaseY - 90 - 220 * chartEnter;
      ctx.fillStyle = VIDEO_COLORS.warmYellow;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Phase B (0.65s..4.0s): Avado Tech Logo + "আজই যোগাযোগ করুন" + Contact Details
  const logoPop = springPop(clamp01((local - 0.65) / 0.6));
  const ctaEnter = easeOutCubic(clamp01((local - 0.95) / 0.6));

  if (logoPop > 0.01) {
    drawAvadoLogoMark(ctx, LOGICAL_WIDTH / 2, 800, logoPop * 1.18);

    ctx.save();
    ctx.globalAlpha = clamp01(logoPop);
    ctx.fillStyle = VIDEO_COLORS.white;
    ctx.font = '800 72px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(EXACT_SCREEN_TEXT.brandName, LOGICAL_WIDTH / 2, 955);
    ctx.restore();
  }

  if (ctaEnter > 0.01) {
    ctx.save();
    ctx.globalAlpha = ctaEnter;
    const slideY = (1 - ctaEnter) * 40;

    // Exact Bangla CTA headline
    ctx.fillStyle = VIDEO_COLORS.warmYellow;
    ctx.font = '700 66px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(EXACT_SCREEN_TEXT.ctaHeadline, LOGICAL_WIDTH / 2, 1085 + slideY);

    // Accent divider line
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    roundRectPath(ctx, LOGICAL_WIDTH / 2 - 140, 1126 + slideY, 280, 5, 3);
    ctx.fill();

    // Clean Contact Details Panel
    const boxW = 820;
    const boxH = 340;
    const boxX = (LOGICAL_WIDTH - boxW) / 2;
    const boxY = 1190 + slideY;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    roundRectPath(ctx, boxX, boxY, boxW, boxH, 32);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();

    const rows = [
      { label: 'Web', value: contact.website || 'avadotech.com' },
      { label: 'Phone', value: contact.phone || '+880 1XXX-XXXXXX' },
      { label: 'Email', value: contact.email || 'hello@avadotech.com' },
    ];

    rows.forEach((row, idx) => {
      const ry = boxY + 84 + idx * 92;
      ctx.fillStyle = VIDEO_COLORS.warmYellow;
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row.label, boxX + 56, ry);

      ctx.fillStyle = VIDEO_COLORS.white;
      ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(row.value, boxX + boxW - 56, ry);

      if (idx < rows.length - 1) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(boxX + 56, ry + 34, boxW - 112, 2);
      }
    });

    ctx.restore();
  }
}

export function renderPromoFrame({
  ctx,
  width,
  height,
  time,
  videoEl,
  contact,
}: RenderFrameInput): void {
  ctx.save();
  const scaleX = width / LOGICAL_WIDTH;
  const scaleY = height / LOGICAL_HEIGHT;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

  drawBackdrop(ctx, time);

  if (time < 9.0) {
    const fadeOut = time > 8.6 ? easeInOutCubic((time - 8.6) / 0.4) : 0;
    drawScene1(ctx, time, fadeOut);
  }

  if (time >= 8.7 && time < 28.6) {
    drawScene2And3(ctx, time, videoEl);
  }

  if (time >= 28.0 && time < 36.1) {
    drawScene4(ctx, time);
  }

  if (time >= 35.8) {
    drawScene5(ctx, time, contact);
  }

  ctx.restore();
}
