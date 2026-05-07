# LinkTalk

منصة تواصل فوري احترافية بين الأصدقاء — شات، مكالمات صوتية وفيديو في الوقت الفعلي.

## Run & Operate

- `pnpm --filter @workspace/linktalk run dev` — تشغيل تطبيق LinkTalk (frontend فقط)
- `pnpm --filter @workspace/api-server run dev` — تشغيل API Server إن احتجت (غير مطلوب للـ frontend)

## Stack

- Vanilla HTML + CSS + JavaScript (بدون React أو أي framework)
- Vite — bundler وخادم تطوير
- Supabase — Auth (Google OAuth) + Realtime + PostgreSQL
- WebRTC — مكالمات صوتية وفيديو مباشرة
- Supabase Realtime — إشارات WebRTC + رسائل فورية

## Where things live

- `artifacts/linktalk/index.html` — الصفحة الرئيسية (كل هيكل HTML)
- `artifacts/linktalk/src/style.css` — كل التنسيقات (Dark Theme)
- `artifacts/linktalk/src/supabase.js` — إعداد Supabase ودوال مساعدة
- `artifacts/linktalk/src/app.js` — منطق التطبيق (Auth, Chat, WebRTC)
- `artifacts/linktalk/public/404.html` — صفحة 404
- `artifacts/linktalk/netlify.toml` — إعدادات Netlify
- `artifacts/linktalk/README.md` — دليل الإعداد والنشر الكامل

## Architecture decisions

- Frontend-only: لا backend خارجي، كل شيء عبر Supabase
- Vanilla JS: لا React/Vue — كود نظيف قابل للصيانة والنشر المباشر
- WebRTC P2P: الاتصال مباشر بين المستخدمين عبر STUN servers
- Supabase Realtime كـ WebRTC Signaling Server
- Vite للبناء — الناتج static files جاهز لـ Netlify

## Product

- تسجيل دخول بـ Google عبر Supabase Auth
- إنشاء غرف خاصة مع رموز دعوة قابلة للمشاركة
- شات فوري real-time عبر Supabase Realtime
- مكالمات صوتية وفيديو عبر WebRTC
- حالة Online/Offline للمستخدمين
- تصميم داكن احترافي (Discord/Telegram inspired)

## User preferences

- Vanilla HTML/CSS/JS فقط — بدون React أو Firebase
- قابل للنشر مباشرة على Netlify
- Supabase للـ Authentication وقاعدة البيانات

## Gotchas

- يجب تعيين VITE_SUPABASE_URL وVITE_SUPABASE_ANON_KEY في ملف .env قبل الاستخدام
- راجع README.md لخطوات إعداد Supabase وتفعيل Google Login
- لتشغيل المكالمات: يجب HTTPS في production (Netlify يوفر ذلك تلقائياً)
- يجب تشغيل SQL في Supabase لإنشاء الجداول قبل استخدام التطبيق

## Pointers

- راجع README.md لدليل الإعداد والنشر الكامل
- راجع src/supabase.js لتغيير إعدادات Supabase
- راجع netlify.toml لإعدادات النشر
