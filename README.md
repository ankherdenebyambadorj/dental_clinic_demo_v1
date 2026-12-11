# Шүдний эмнэлгийн систем

Ажилтны веб (`/`, `/doctor`), онлайн захиалга (`/book`), үйлчлүүлэгчийн апп (`/app`) нэг кодоос.
Эмнэлэг бүрт тусад нь deploy хийнэ. Эмнэлгийн нэр, утас, хаяг, лого, вэб сайт `settings` хүснэгтээс уншигдана.

## Render дээр deploy хийх

Render → New → **Web Service** → энэ репо.

| Талбар        | Утга                                    |
| ------------- | --------------------------------------- |
| Runtime       | Node (22 буюу түүнээс дээш)             |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start`                             |

`--include=dev`: `NODE_ENV=production` тавьсан үед ч build хэрэгслүүд (esbuild, Tailwind) суулгагдана.

**Environment** хэсэгт дараах 5 утгыг нэмнэ (аль нэг нь дутуу бол сервер монгол мессежээр зогсоно):

| Нэр                         | Хаанаас авах                            |
| --------------------------- | --------------------------------------- |
| `SUPABASE_URL`              | Supabase → Project Settings → API       |
| `SUPABASE_ANON_KEY`         | Publishable key (`sb_publishable_...`)  |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key (`sb_secret_...`)            |
| `DATABASE_URL`              | Supabase → Connect → **Session pooler** |
| `ADMIN_EMAIL`               | Анхны админ болох Google и-мэйл         |

## Supabase тохиргоо

1. **SQL Editor**: `supabase/migrations/` доторх файлуудыг нэрийн дарааллаар (0001 → 0006) нэг нэгээр нь хуулж ажиллуулна.
   Демо өгөгдөл хэрэгтэй бол дараа нь `supabase/seed.sql`-ийг ажиллуулна (зөвхөн хуурамч өгөгдөл).
   `supabase/test/` доторх файлыг Supabase-д **хэзээ ч** бүү ажиллуулаарай: зөвхөн тестэд зориулсан.
2. **Authentication → Sign In / Providers → Google**-ийг идэвхжүүлнэ.
3. **Authentication → URL Configuration**: Site URL = таны систем (жишээ нь `https://app.clinic.mn`),
   Redirect URLs-д `https://app.clinic.mn/**` нэмнэ. Систем одоогийн хуудасны origin-ийг буцах хаяг болгодог.
4. Лого: Storage → `branding` bucket (нийтийн) → зураг оруулаад, `settings.clinic_logo`-д замыг нь (жишээ нь `logo.png`) бичнэ.
   Өвчтөний файлууд `patient-files` хувийн bucket-д хадгалагдана.

Анхны нэвтрэлт: `ADMIN_EMAIL`-тэй ижил, баталгаажсан Google и-мэйлээр нэвтэрвэл (идэвхтэй админ байхгүй үед) админ үүснэ.
Бусад ажилтныг админ урина (`POST /api/team/invites`): урилга нь зөвхөн и-мэйл, үүрэг, салбарын бичлэг; и-мэйл илгээхгүй.

## Үйлчлүүлэгчийн апп (`/app`, суулгадаг PWA)

- Google-ээр нэвтэрч, ресепшн өвчтөний бүртгэлтэй холбосны дараа табууд нээгдэнэ: Нүүр, Захиалга, Эмчилгээ, Төлбөр, Профайл.
- Цуцлах, солих товч болон "Дүрэм"-ийн текст `settings`-ийн тооноос (free/lock hours, max moves) серверт бодогдоно.
- Manifest-ийг сервер эмнэлгийн нэрээр үүсгэнэ: `/app/manifest.webmanifest` (short_name нь эхний 12 тэмдэгт, start_url `/app`).
  Дүрс: `/app/icons/192.png`, `/app/icons/512.png` — оруулсан логог хэмжээг нь өөрчилнө, лого байхгүй бол шүдний дүрс.
  Суулгасан апп хуучин нэрээ хадгална; эмнэлгийн нэр солигдвол дахин суулгаж байж шинэ нэр гарна.
- Интернэтгүй үед: сүүлийн мэдээллийг зөвхөн харуулж "Интернэт алга" гэж бичнэ, бүх өөрчлөлт хаагдана.
  Service worker (`/app/sw.js`) зөвхөн аппын бүрхүүлийг кэшилнэ; API, файл, рентген зураг хэзээ ч кэшлэгдэхгүй.
  Render дээр `RENDER_GIT_COMMIT` автоматаар өгөгдөх тул deploy бүрт бүрхүүл шинэчлэгдэнэ.
- `/doctor` апп дараа нь `server/features/pwa/pwa-areas.ts`-д бүртгэгдээд ижил manifest, дүрс, офлайн логикийг (`src/features/pwa/`) ашиглана.

## Орон нутагт ажиллуулах

```bash
service postgresql start
```

```bash
npm ci
```

```bash
npm run db:local
```

```bash
npm run dev
```

Supabase түлхүүргүй хөгжүүлэлтийн горимд "Google-ээр нэвтрэх" товч и-мэйл асууна (хуурамч нэвтрэлт, зөвхөн development).
`npm run db:local` нь `postgresql://postgres:postgres@localhost:5432/dental_dev` санд stub, migration, seed-ийг ачаална.

## Тест

| Команд                              | Юуг шалгах                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm test`                          | Цэвэр дүрмүүд (цаг, цуцлалт, төлбөр, файл, эрх, тохиргоо)                                  |
| `npm run test:db`                   | PostgreSQL 16 дээр API + өгөгдлийн сан (`TEST_DATABASE_URL`, анхдагч `dental_test`)        |
| `npm run test:e2e`                  | Нэвтрэх дэлгэц, онлайн захиалга (Playwright; `dental_e2e` санд жинхэнэ сервертэй нэг тест) |
| `npm run lint`, `npm run typecheck` | ESLint, TypeScript strict                                                                  |
| Команд                              | Юуг шалгах                                                                                 |
| ----------------------------------- | -----------------------------------------------------------------------------------        |
| `npm test`                          | Цэвэр дүрмүүд (цаг, цуцлалт, төлбөр, файл, эрх, тохиргоо)                                  |
| `npm run test:db`                   | PostgreSQL 16 дээр API + өгөгдлийн сан (`TEST_DATABASE_URL`, анхдагч `dental_test`)        |
| `npm run test:e2e`                  | Playwright: нэвтрэх, `/app`, `/book` + админ, ресепшн, эмч бүх хэсгийг товшино             |
| `npm run lint`, `npm run typecheck` | ESLint, TypeScript strict                                                                  |

`npm run test:e2e` нь жинхэнэ серверийг хуурамч нэвтрэлттэй, `dental_e2e` санд (`E2E_DATABASE_URL`) ажиллуулна:
сан бүр ажиллах бүрт шинээр үүсч, seed болон одоогийн цагийн эргэн тойронд хэдэн хуурамч захиалга нэмэгдэнэ.
`CHROME_PATH` байвал суусан Chrome-ыг ашиглана. Улаанбаатарын цагаар шөнө дундын ойролцоо ажиллуулбал
өнөөдрийн захиалга маргааш руу шилжиж тест унаж болно.

GitHub Actions (`.github/workflows/ci.yml`) бүгдийг тусдаа тестийн PostgreSQL дээр ажиллуулна.
