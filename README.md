# Kshema — AI Recovery Agent

Post-discharge patient recovery monitoring with **MongoDB** + Gemini AI.

---

## Quick Start

### 1. Install MongoDB (if not already installed)

**Windows:** Download from https://www.mongodb.com/try/download/community  
Choose "Windows" → MSI → Install as a Service (it will auto-start)

**Or use MongoDB Atlas (free cloud):**
1. Sign up at https://cloud.mongodb.com
2. Create a free cluster
3. Get your connection string and paste it in `.env.local`

---

### 2. Install Node dependencies
```bash
npm install
```

### 3. Configure `.env.local`
```env
GEMINI_API_KEY=AIza...your_gemini_key_here
MONGODB_URI=mongodb://127.0.0.1:27017/kshema
```
> For Atlas: `MONGODB_URI=mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/kshema`

### 4. Run
```bash
npm run dev
```
Open → **http://localhost:3001**

On first run, MongoDB is seeded with 3 staff accounts and 4 demo patients automatically.

---

## Demo Login Credentials

| Role           | Email                     | Password    |
|----------------|---------------------------|-------------|
| Hospital Admin | admin@kshema.health       | Admin@123   |
| Senior Doctor  | doctor@kshema.health      | Doctor@123  |
| Head Nurse     | nurse@kshema.health       | Nurse@123   |

---

## MongoDB Database Structure

### Collections

#### `users`
Hospital staff accounts (doctors, nurses, admins)
```
name, email, password (SHA-256), role, hospital, created_at
```

#### `sessions`
Login session tokens (expire after 8 hours)
```
token, user_id → users, expires_at
```

#### `patients` — Full patient profile
```
Demographics:   name, age, gender, phone, address, preferred_language (en/te/hi)
Emergency:      emergency_contact { name, phone, relation }
Clinical:       surgery_type, disease, discharge_date, doctor_assigned, hospital,
                ward, blood_group, allergies[], prescription_notes
Monitoring:     monitoring_frequency, age_tier (18-50/51-64/65-74/75+),
                channel (WhatsApp/Voice Note/IVR Call)
Recovery State: status (Stable/Monitor/Critical/Discharged)
                risk_level (Low/Medium/High)
                recovery_score (0–100, updated after every check-in)
                score_history [{ score, recorded_at }] — last 60 entries
Tracking:       last_checkin_at, next_checkin_at
                total_checkins, missed_checkins, medication_adherence_pct
```

#### `checkins` — Every WhatsApp / Call update from a patient
```
patient_id → patients
message         — raw text received from patient
source          — WhatsApp | Call | IVR | Manual
language        — en | te | hi (auto-detected)
analysis {      — Gemini AI result
  summary, symptoms[], risk_score (1-10), recommendation
}
vitals {        — extracted from message (optional)
  pain_level, temperature, bp_systolic, bp_diastolic, blood_sugar, oxygen_sats
}
medication_taken  — boolean
wound_condition   — Clean | Redness | Swelling | Discharge | Unknown
mood              — Good | Fair | Poor
created_at
```

---

## Recovery Score Formula

After each check-in, the score (0–100) is recalculated:

| Signal              | Weight |
|---------------------|--------|
| Pain / Risk Level   | 35%    |
| Medication Adherence| 25%    |
| Mood                | 15%    |
| Appetite            | 15%    |
| No Warning Signs    | 10%    |

**48-hour trend:** If score drops 15+ points within 48 hours → auto-escalate to Monitor

---

## API Endpoints

### Auth
| Method | Endpoint             | Description              |
|--------|----------------------|--------------------------|
| POST   | /api/auth/login      | Login → returns token    |
| POST   | /api/auth/register   | Sign up new staff account|
| POST   | /api/auth/logout     | Invalidate session       |

### Patients
| Method | Endpoint                      | Description                    |
|--------|-------------------------------|--------------------------------|
| GET    | /api/patients                 | List all patients              |
| GET    | /api/patients/:id             | Get patient with score history |
| POST   | /api/patients                 | Register new patient           |
| PATCH  | /api/patients/:id             | Update patient profile         |

### Check-ins
| Method | Endpoint                      | Description                              |
|--------|-------------------------------|------------------------------------------|
| GET    | /api/patients/:id/checkins    | All check-ins for a patient             |
| POST   | /api/checkins                 | Receive new update (WhatsApp/Call/IVR)  |
| POST   | /api/simulate/check-in        | Simulate a random patient update (demo) |

### Dashboard
| Method | Endpoint    | Description          |
|--------|-------------|----------------------|
| GET    | /api/stats  | Aggregate stats      |

---

## Scripts

| Command          | What it does                       |
|------------------|------------------------------------|
| `npm run dev`    | Start dev server at :3001          |
| `npm run build`  | Build frontend to `dist/`          |
| `npm run preview`| Serve production build             |
| `npm run clean`  | Delete `dist/` only                |
