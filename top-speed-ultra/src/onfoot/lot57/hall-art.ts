// The room's painted artwork. All of this shares the existing two canvas maps.
import { LOT57_NAME } from '../../game/venue-names';

export const nameplate = LOT57_NAME.toUpperCase();
export const gold = '#ffce70', blue = '#003652';
type Canvas = CanvasRenderingContext2D;

export function diamond(g: Canvas, cx: number, cy: number, w: number) {
  g.save();
  g.translate(cx, cy); g.scale(w / 100, w / 100);
  g.strokeStyle = gold; g.lineWidth = 3.5; g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(-48, -13); g.lineTo(-31, -34); g.lineTo(31, -34);
  g.lineTo(48, -13); g.lineTo(0, 40); g.closePath();
  g.lineTo(48, -13);
  g.moveTo(-31, -34); g.lineTo(-18, -13); g.lineTo(0, 40);
  g.lineTo(18, -13); g.lineTo(31, -34);
  g.moveTo(-18, -13); g.lineTo(0, -34); g.lineTo(18, -13);
  g.stroke(); g.restore();
}

// Original key art on the TVs, drawn at 184 × 104 within the sign atlas.
export function pursuitCard(g: Canvas, left: number, night: boolean) {
  g.save(); g.translate(left, 870);
  g.beginPath(); g.rect(0, 0, 184, 104); g.clip();
  const sky = g.createLinearGradient(0, 0, 0, 60);
  sky.addColorStop(0, night ? '#331954' : '#1369a7');
  sky.addColorStop(0.72, night ? '#c44670' : '#7edbfb');
  sky.addColorStop(1, night ? '#ffad47' : '#fff2bd');
  g.fillStyle = sky; g.fillRect(0, 0, 184, 104);
  g.fillStyle = '#fffbc0'; g.beginPath(); g.arc(124, 43, 14, 0, 7); g.fill();
  g.fillStyle = '#25304b';
  for (let i = 0; i < 26; i++) {
    const h = 10 + 9 * Math.cos(4 * i) + 4 * Math.sin(i);
    g.fillRect(i * 7, 60 - h, 6, h);
  }
  g.fillStyle = '#3c4452'; g.fillRect(0, 58, 184, 46);
  for (const side of [-1, 1]) {
    g.strokeStyle = '#fce3b3'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(92 + side * 4, 58); g.lineTo(92 + side * 114, 104); g.stroke();
    g.setLineDash([4, 3]); g.beginPath(); g.moveTo(92, 58); g.lineTo(92 + side * 55, 104); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(92 + side * 68, 61);
    g.fillStyle = '#121c35'; g.fillRect(-1, -39, 3, 40);
    for (let k = 0; k < 9; k++) {
      g.save(); g.translate(0, -39); g.rotate(k * 0.7);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(8, -6, 14, 2); g.lineTo(8, 0); g.fill(); g.restore();
    }
    g.restore();
  }
  g.translate(night ? 103 : 81, 83);
  g.fillStyle = '#081326'; g.fillRect(-27, -7, 54, 15);
  g.fillStyle = night ? '#3bdcfc' : '#ff5a23';
  g.beginPath(); g.moveTo(-26, 1); g.lineTo(-29, -9); g.lineTo(-19, -11);
  g.lineTo(-14, -18); g.lineTo(14, -18); g.lineTo(19, -11); g.lineTo(29, -9); g.lineTo(26, 1); g.fill();
  g.fillStyle = '#151439'; g.fillRect(-14, -16, 28, 6); g.fillRect(-27, -8, 54, 6);
  g.fillStyle = '#ff3636'; g.fillRect(-25, -7, 50, 3);
  g.fillStyle = '#fff'; g.fillRect(-5, -2, 10, 4);
  g.restore();
}

// A continuous west-wall composition. The bays on the opposite wall use individual sections.
export function citrus(g: Canvas) {
  g.save();
  g.beginPath(); g.rect(0, 0, 600, 180); g.clip();
  g.fillStyle = '#ffe3af'; g.fillRect(0, 0, 600, 180);
  g.fillStyle = '#09535a';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(145, 0); g.lineTo(210, 66);
  g.lineTo(294, 0); g.lineTo(430, 0); g.lineTo(286, 180); g.lineTo(0, 180); g.fill();
  // Rind, segments, leaves.
  for (const [x, y, r] of [[54, 157, 104], [573, 185, 96]]) {
    g.fillStyle = '#f8af23'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = '#ffe8af'; g.lineWidth = 3;
    for (let k = 0; k < 12; k++) {
      g.fillStyle = ['#ee6610', '#ff8317', '#ff9522'][k % 3];
      g.beginPath(); g.moveTo(x, y);
      g.arc(x, y, r - 8, k * Math.PI / 6, (k + 1) * Math.PI / 6);
      g.closePath(); g.fill(); g.stroke();
    }
    for (const side of [-1, 1]) {
      g.save(); g.translate(x, y - r + 7); g.scale(side, 1);
      g.fillStyle = side < 0 ? '#178375' : '#073e49';
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(4, -46, 51, -42);
      g.quadraticCurveTo(32, -6, 0, 0); g.fill(); g.restore();
    }
  }
  // Sunburst and interlocking hills.
  for (let k = 0; k < 9; k++) {
    g.fillStyle = k % 2 ? '#ed8815' : '#ffbd2e';
    g.beginPath(); g.moveTo(445, 121);
    g.arc(445, 121, 190, (k / 9 - 1) * Math.PI, (k / 9 - 0.945) * Math.PI); g.fill();
  }
  g.fillStyle = '#ff9c16'; g.beginPath(); g.arc(445, 121, 56, 0, 7); g.fill();
  for (const [i, fill] of ['#008880', '#09535a', '#082e49'].entries()) {
    const y = 118 + i * 20;
    g.fillStyle = fill; g.beginPath(); g.moveTo(45 + 44 * i, 180);
    g.bezierCurveTo(166, y - 95, 210, y, 281, y);
    g.quadraticCurveTo(411, y - 8, 600, y + 46); g.lineTo(600, 180); g.fill();
  }
  // A die-cut deep-blue centre on the longer bays.
  g.fillStyle = blue; g.beginPath(); g.moveTo(156, 80); g.lineTo(225, 0); g.lineTo(357, 0);
  g.lineTo(424, 80); g.lineTo(359, 151); g.lineTo(225, 151); g.fill();
  diamond(g, 291, 30, 45);
  g.fillStyle = gold; g.font = 'bold 30px Arial, sans-serif'; g.textAlign = 'center';
  nameplate.split(' ').forEach((word, i) => g.fillText(word, 291, 83 + 35 * i, 179));
  g.restore();
}
