// ملف إعدادات Vite: أداة تشغيل وبناء مشروع React
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// نفعّل إضافة React ونجعل المسارات نسبية حتى يعمل البناء من أي مجلد
export default defineConfig({ plugins: [react()], base: './' });
