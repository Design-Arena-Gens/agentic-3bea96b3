# Attedly - Multi-Tenant Kiosk Attendance SaaS

AI-powered contactless attendance system with facial recognition and real-time analytics.

## Features

- 🎯 **Multi-Tenant Architecture** - Secure organization isolation with API keys
- 📸 **Facial Recognition** - On-device AI with 128-d embeddings stored in pgvector
- 🔒 **Liveness Detection** - Passive (blink/smile) and active (head-turn) verification
- 📊 **Real-Time Analytics** - Live dashboard with attendance insights
- 🚀 **Supabase Backend** - PostgreSQL + pgvector + Realtime subscriptions
- 💼 **Kiosk Mode** - Tablet-optimized check-in interface

## Tech Stack

- **Frontend**: Next.js 14, React, TypeScript, Tailwind CSS
- **Backend**: Supabase (PostgreSQL + pgvector, Auth, Realtime, Edge Functions)
- **State Management**: Zustand
- **AI/ML**: Simulated face detection (TensorFlow.js-ready)
- **Icons**: Lucide React

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Supabase

Create a Supabase project at [supabase.com](https://supabase.com)

#### Enable pgvector Extension

In Supabase SQL Editor, run:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

#### Create Database Schema

Run the SQL from `lib/db-schema.sql` in Supabase SQL Editor

#### Configure Environment Variables

Update `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### 3. Run Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000)

## Usage

### Setup Organization (Admin)

1. Go to **Admin Dashboard** → Create a demo organization
2. Copy the **API Key** for kiosk setup

### Link Kiosk Device

1. Go to **Setup Kiosk**
2. Enter the organization **API Key**
3. Device is now linked to the organization

### Enroll Employees

1. From kiosk, click **Enroll**
2. Allow camera access
3. Capture face (generates 128-d embedding)
4. Enter employee details
5. Face vector is stored in Supabase with pgvector

### Check-In Flow

1. Employee positions in front of kiosk
2. Face detection activates
3. Liveness verification (blink/smile)
4. Vector similarity search finds matching employee
5. Attendance logged to database
6. Success message displayed

### View Analytics

1. Go to **Admin Dashboard**
2. Select organization
3. View real-time attendance feed
4. See statistics:
   - Total employees
   - Present today
   - Attendance rate
   - Late arrivals

## Database Schema

### Organizations
- `id` (UUID)
- `name` (TEXT)
- `api_key` (TEXT, unique)
- `subscription_tier` (free/pro/enterprise)

### Employees
- `id` (UUID)
- `org_id` (FK → organizations)
- `name` (TEXT)
- `face_vector` (VECTOR(128)) - pgvector type
- `department` (TEXT)

### Attendance Logs
- `id` (UUID)
- `org_id` (FK → organizations)
- `employee_id` (FK → employees)
- `timestamp` (TIMESTAMPTZ)
- `status` (check_in/check_out)
- `confidence_score` (FLOAT)

## Supabase Edge Functions

### match-face

Vector similarity search for face matching:

```typescript
POST /match-face
{
  "embedding": [128-d array],
  "orgId": "uuid",
  "threshold": 0.7
}
```

Deploy:
```bash
supabase functions deploy match-face
```

## Row-Level Security (RLS)

All tables have RLS enabled with policies that enforce:
- Organization isolation
- API key validation
- Secure multi-tenancy

## Production Deployment

### Vercel

```bash
vercel deploy --prod
```

### Environment Variables

Add to Vercel:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

## Face Detection Notes

Current implementation uses **simulated** face detection for demo purposes.

For production, integrate:
- **TensorFlow.js** + **MobileFaceNet** for embeddings
- **face-api.js** for browser-based detection
- **Google ML Kit** (mobile) for native apps

## Security

- ✅ API key authentication
- ✅ Row-Level Security (RLS)
- ✅ No raw images stored (only embeddings)
- ✅ Multi-tenant data isolation
- ✅ HTTPS-only connections

## License

MIT