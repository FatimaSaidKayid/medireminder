// صوت التنبيه: نولده بواسطة Web Audio API بدون الحاجة لملف صوتي
let ctx;

// ينشئ مشغل الصوت مرة واحدة ويعيد تفعيله إن كان موقوفاً
function audio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  ctx = ctx || new Ctx();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// المتصفحات تمنع الصوت قبل تفاعل المستخدم، لذلك نفعله مع أول ضغطة
export function unlockSound() {
  const unlock = () => audio();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
}

// يشغل نغمة تنبيه من ثلاث مجموعات متتالية
export function playAlarm() {
  const a = audio();
  if (!a) return;
  [0, 0.7, 1.4].forEach((start) => [880, 1175].forEach((freq, i) => {
    const t = a.currentTime + start + i * 0.18;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.frequency.value = freq;
    // نرفع الصوت ثم نخفضه تدريجياً لتكون النغمة واضحة وغير مزعجة
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + 0.32);
  }));
  // اهتزاز الهاتف إن كان يدعم ذلك
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* غير مدعوم */ }
}
