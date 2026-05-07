# LinkTalk 🔗

> منصة تواصل فوري احترافية بين الأصدقاء — شات، مكالمات صوتية وفيديو في الوقت الفعلي.

---

## ⚡ المميزات

- **تسجيل دخول بـ Google** عبر Supabase Auth
- **شات فوري Real-time** مع Supabase Realtime
- **غرف خاصة** مع رموز دعوة قابلة للمشاركة
- **مكالمات صوتية وفيديو** عبر WebRTC
- **حالة Online/Offline** للمستخدمين
- **إشعارات** عند دخول الأصدقاء
- تصميم احترافي مستوحى من Discord وTelegram
- متجاوب مع الجوال والكمبيوتر

---

## 🗂️ هيكل الملفات

```
linktalk/
├── index.html          # الصفحة الرئيسية (HTML كامل للتطبيق)
├── src/
│   ├── style.css       # جميع التنسيقات (Dark Theme)
│   ├── supabase.js     # إعداد Supabase والدوال المساعدة
│   └── app.js          # منطق التطبيق (Auth, Chat, WebRTC)
├── public/
│   └── 404.html        # صفحة 404 مخصصة
├── netlify.toml        # إعدادات النشر على Netlify
├── .env.example        # نموذج متغيرات البيئة
└── README.md           # هذا الملف
```

---

## 🚀 البدء السريع

### الخطوة 1: إنشاء مشروع Supabase

1. اذهب إلى [supabase.com](https://supabase.com) وأنشئ حساباً مجانياً
2. انقر **"New Project"** وأدخل:
   - اسم المشروع: `linktalk`
   - كلمة مرور قاعدة البيانات (احفظها)
   - المنطقة الجغرافية: اختر الأقرب لمستخدميك
3. انتظر حتى يكتمل إنشاء المشروع (~2 دقيقة)

---

### الخطوة 2: إعداد قاعدة البيانات

1. في لوحة تحكم Supabase، اذهب إلى **SQL Editor**
2. انقر **"New Query"** والصق هذا الكود:

```sql
-- تفعيل UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- جدول الملفات الشخصية
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  avatar_url TEXT,
  email TEXT,
  status TEXT DEFAULT 'online',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- جدول الغرف
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE NOT NULL,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- أعضاء الغرف
CREATE TABLE IF NOT EXISTS room_members (
  room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

-- الرسائل
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- تفعيل Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- السماح للمستخدمين المسجلين بالوصول
CREATE POLICY "Public profiles" ON profiles FOR ALL TO authenticated USING (true);
CREATE POLICY "Public rooms" ON rooms FOR ALL TO authenticated USING (true);
CREATE POLICY "Public room_members" ON room_members FOR ALL TO authenticated USING (true);
CREATE POLICY "Public messages" ON messages FOR ALL TO authenticated USING (true);

-- تفعيل Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE profiles;
```

3. انقر **"Run"** لتنفيذ الكود

---

### الخطوة 3: تفعيل تسجيل الدخول بـ Google

1. في لوحة Supabase، اذهب إلى **Authentication → Providers**
2. ابحث عن **Google** وفعّله
3. ستحتاج إلى Google OAuth credentials:
   - اذهب إلى [Google Cloud Console](https://console.cloud.google.com)
   - أنشئ مشروعاً جديداً أو استخدم موجوداً
   - اذهب إلى **APIs & Services → Credentials**
   - انقر **Create Credentials → OAuth Client ID**
   - اختر **Web application**
   - في **Authorized redirect URIs** أضف:
     ```
     https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback
     ```
   - انسخ **Client ID** و **Client Secret**
4. ارجع لـ Supabase وأدخل الـ Client ID والـ Client Secret
5. انقر **Save**

---

### الخطوة 4: إضافة API Keys في الكود

الطريقة الأولى — عبر ملف `.env` (للتطوير المحلي):

```bash
# انسخ ملف .env.example
cp .env.example .env
```

ثم افتح `.env` وأضف بياناتك:

```env
VITE_SUPABASE_URL=https://xxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

أين تجد هذه القيم؟
- في Supabase Dashboard → **Settings → API**
- انسخ **Project URL** و **anon/public key**

الطريقة الثانية — تعديل مباشر في `src/supabase.js`:

```javascript
export const SUPABASE_CONFIG = {
  url: "https://YOUR_PROJECT_ID.supabase.co",
  anonKey: "YOUR_ANON_PUBLIC_KEY",
};
```

---

### الخطوة 5: تشغيل المشروع محلياً

```bash
# تثبيت التبعيات
npm install

# تشغيل خادم التطوير
npm run dev

# افتح المتصفح على
http://localhost:3000
```

---

### الخطوة 6: النشر على Netlify

#### الطريقة السريعة (Netlify UI):

1. اذهب إلى [netlify.com](https://netlify.com) وأنشئ حساباً
2. انقر **"Add new site → Import an existing project"**
3. وصّل حسابك بـ GitHub/GitLab وارفع المشروع
4. أو استخدم **Deploy manually**:
   ```bash
   npm run build
   # ثم ارفع مجلد dist/public على Netlify
   ```

#### إضافة Environment Variables في Netlify:

1. في لوحة Netlify، اذهب إلى **Site settings → Environment variables**
2. أضف المتغيرات التالية:
   ```
   VITE_SUPABASE_URL = https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY = your-anon-key
   ```
3. أعد نشر الموقع

#### تحديث Authorized URLs في Google & Supabase:

بعد الحصول على رابط Netlify (مثل `https://linktalk-xyz.netlify.app`)، اذهب إلى:
- **Supabase → Authentication → URL Configuration**
- أضف رابط Netlify في **Site URL** و **Redirect URLs**
- في **Google Cloud Console → OAuth Client**, أضف رابط Netlify إلى **Authorized JavaScript origins**

---

## 🔒 الأمان

- جميع البيانات محمية بـ Row Level Security في Supabase
- OAuth مع Google — لا يتم تخزين كلمات مرور
- إشارات WebRTC تمر عبر Supabase Realtime (مشفرة)
- الـ anon key آمن للاستخدام في الـ Frontend (مع RLS مفعّل)

---

## 🛠️ المشاكل الشائعة

| المشكلة | الحل |
|---------|------|
| `تسجيل الدخول لا يعمل` | تأكد من تفعيل Google Provider في Supabase وإضافة Redirect URI الصحيح |
| `الرسائل لا تظهر` | تأكد من تنفيذ SQL الخاص بإنشاء الجداول وتفعيل RLS |
| `المكالمات لا تعمل` | تأكد من السماح للمتصفح بالوصول إلى الكاميرا والمايك |
| `الموقع يعمل محلياً لكن لا يعمل على Netlify` | تأكد من إضافة متغيرات البيئة في إعدادات Netlify |

---

## 📦 التقنيات المستخدمة

- **HTML5 + CSS3 + Vanilla JavaScript** — بدون أي إطار عمل
- **Vite** — لتجميع الملفات وخادم التطوير
- **Supabase** — Auth + Realtime Database + PostgreSQL
- **WebRTC** — مكالمات صوتية وفيديو مباشرة
- **Supabase Realtime** — لإشارات WebRTC والرسائل الفورية
- **Google Fonts (Inter)** — للخط

---

## 📄 الترخيص

MIT License — استخدم المشروع بحرية
