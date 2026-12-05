let ctx;

function audio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  ctx = ctx || new Ctx();
  if (ctx.state === 'suspended') ctx.resume().catch(() => { });
  return ctx;
}

export function unlockSound() {
  const unlock = () => audio();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
}

export function playAlarm() {
  const a = audio();
  if (!a) return;
  [0, 0.7, 1.4].forEach((start) => [880, 1175].forEach((freq, i) => {
    const t = a.currentTime + start + i * 0.18;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + 0.32);
  }));
  try { navigator.vibrate?.([200, 100, 200]); } catch { }
}
