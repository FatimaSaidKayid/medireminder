// نافذة التنبيه: تظهر مع الصوت عند حلول موعد الجرعة
import { useEffect, useState } from 'react';
import { FaBell } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { playAlarm, unlockSound } from '../utils/sound.js';
import { Modal, DoseActions } from './UI.jsx';

export default function Alarm({ alerts }) {
  const { settings, t } = useApp();
  const [closed, setClosed] = useState([]);
  // أول جرعة حان موعدها ولم يغلق المستخدم نافذتها
  const current = alerts.find((a) => a.type === 'due' && !closed.includes(a.key));
  const key = current?.key;
  const sound = settings.sound !== false;

  // تهيئة الصوت مع أول تفاعل
  useEffect(unlockSound, []);

  // نشغل الصوت فوراً ثم نكرره كل 15 ثانية حتى يستجيب المستخدم
  useEffect(() => {
    if (!key || !sound) return undefined;
    playAlarm();
    const timer = setInterval(playAlarm, 15000);
    return () => clearInterval(timer);
  }, [key, sound]);

  if (!current) return null;
  const close = () => setClosed((c) => [...c, current.key]);
  return (
    <Modal title={current.title} onClose={close}>
      <div className="alarm"><FaBell /><b>{current.body}</b></div>
      <DoseActions dose={current.dose} onDone={close} />
      <button className="link" onClick={close}>{t('إيقاف الصوت وإغلاق', 'Silence and close')}</button>
    </Modal>
  );
}
