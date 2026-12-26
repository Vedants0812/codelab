import { TrackScene } from '@/components/world/scene';
import { loadRecorded } from '@/engine/recorded';
import { shapeOf } from '@/engine/shape';
import { courseOf } from '@/engine/track';

const W = 1200, H = 630;
/** The scene is drawn larger than the picture and cropped, which brings the ball closer. */
const CLOSER = 1.35;

/** Draws the picture people see when the site's link is shared: the homepage's run, with its headline. */
export async function shareImage(box: HTMLElement, step = 9, turn = 0, tilt = 0.4): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = `width:${W * CLOSER}px;height:${H * CLOSER}px;display:block`;
  box.replaceChildren(canvas);
  const scene = new TrackScene(canvas, courseOf(shapeOf(await loadRecorded('fibonacci')), false), { broken: false, calls: [], still: true, light: false });
  scene.setView('chase');
  scene.setInsets({ left: 400, right: 0, top: 0, bottom: 0 });
  scene.snapshot(step, turn, tilt, 1);
  await new Promise(r => setTimeout(r, 80));
  const photo = new Image();
  photo.src = scene.snapshot(step, turn, tilt, 1);
  await photo.decode();
  scene.dispose();

  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const c = out.getContext('2d')!;
  c.drawImage(photo, -150, -95, W * CLOSER, H * CLOSER);
  const fade = c.createLinearGradient(0, 0, W * 0.66, 0);
  fade.addColorStop(0.3, '#07090c'); fade.addColorStop(0.68, 'rgba(7, 9, 12, .86)'); fade.addColorStop(1, 'rgba(7, 9, 12, 0)');
  c.fillStyle = fade; c.fillRect(0, 0, W, H);

  // The logo, from components/Chrome.tsx.
  c.save(); c.translate(68, 62); c.scale(1.9, 1.9);
  c.strokeStyle = '#ffb454'; c.lineWidth = 3.4; c.lineCap = 'round';
  c.stroke(new Path2D('M23.2 23.2A10.2 10.2 0 1 1 20.6 6.9'));
  const steel = c.createRadialGradient(22.8, 8.4, 0, 24.4, 10.2, 5.6);
  steel.addColorStop(0, '#fff'); steel.addColorStop(0.45, '#b9c2cf'); steel.addColorStop(1, '#3a414c');
  c.fillStyle = steel; c.beginPath(); c.arc(24.4, 10.2, 4.6, 0, Math.PI * 2); c.fill();
  c.restore();

  const sans = getComputedStyle(document.body).fontFamily;
  await Promise.all([600, 400].map(w => document.fonts.load(`${w} 40px ${sans}`)));
  c.fillStyle = '#eef1f5'; c.textBaseline = 'alphabetic';
  c.font = `600 34px ${sans}`; c.letterSpacing = '-0.7px'; c.fillText('CodeLab', 142, 105);
  c.font = `600 92px ${sans}`; c.letterSpacing = '-4.2px';
  ['See exactly', 'what your', 'code does'].forEach((line, i) => c.fillText(line, 68, 268 + i * 94));
  c.fillStyle = '#b4bcc8'; c.font = `400 31px ${sans}`; c.letterSpacing = '-0.3px';
  c.fillText('Paste any Python program and watch it run.', 70, 540);
  return out.toDataURL('image/jpeg', 0.88);
}
