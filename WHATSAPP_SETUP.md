# 📱 Kshema WhatsApp Setup Guide
## Twilio + ngrok (Local Development)

---

## STEP 1 — Fill in your `.env.local`

Open `.env.local` and replace these 3 values with your real Twilio credentials:

```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx   ← from console.twilio.com
TWILIO_AUTH_TOKEN=your_real_auth_token_here             ← from console.twilio.com
TWILIO_WHATSAPP_FROM=+14155238886                       ← sandbox number (keep as-is)
```

Find these at: **https://console.twilio.com** → top of the page (Account Info box)

---

## STEP 2 — Install & Start ngrok

ngrok creates a public HTTPS tunnel to your local server.

### Install ngrok
```bash
# macOS
brew install ngrok

# Windows (PowerShell)
choco install ngrok
# OR download directly: https://ngrok.com/download

# Linux
snap install ngrok
```

### Sign up & authenticate (one-time)
1. Go to https://ngrok.com → Sign up free
2. Copy your authtoken from the dashboard
3. Run:
```bash
ngrok config add-authtoken YOUR_NGROK_AUTHTOKEN
```

### Start ngrok (run this EVERY time you develop)
```bash
ngrok http 3001
```

You'll see output like:
```
Forwarding   https://abc123def456.ngrok-free.app → http://localhost:3001
```

📋 **Copy that `https://...ngrok-free.app` URL** — you need it for Step 3.

> ⚠️ Free ngrok URLs change every restart. For a stable URL, upgrade ngrok ($8/mo)
> or deploy to Railway/Render (see bottom of this guide).

---

## STEP 3 — Set Twilio Webhook

1. Go to **https://console.twilio.com**
2. Navigate to: **Messaging → Try it out → Send a WhatsApp message**
3. Click **Sandbox Settings** tab
4. Set **"WHEN A MESSAGE COMES IN"** to:
   ```
   https://YOUR-NGROK-URL.ngrok-free.app/api/whatsapp/webhook
   ```
   Method: **HTTP POST**

5. Click **Save**

---

## STEP 4 — Join Twilio Sandbox (patient side)

For testing, each phone number must join your sandbox first:

1. In Twilio Console → **Sandbox Settings**, copy the **"join xxxxxx"** code
2. From your test phone (or patient's phone), WhatsApp this number:
   ```
   +14155238886
   ```
   With the message:
   ```
   join xxxxxx
   ```
3. You'll get a confirmation reply from Twilio ✅

> 💡 For production (real patients without joining), you need a **Twilio WhatsApp Business Account**
> Apply at: https://www.twilio.com/whatsapp/request-access

---

## STEP 5 — Start Kshema

Run both in separate terminals:

**Terminal 1 — ngrok:**
```bash
ngrok http 3001
```

**Terminal 2 — Kshema server:**
```bash
npm run dev
```

---

## STEP 6 — Test the full flow

1. Open Kshema in browser: **http://localhost:3001**
2. Register a new patient with a WhatsApp-enabled phone number
3. Within seconds, the phone should receive:

```
Hello [Name]! 👋

Welcome from *Kshema Hospital*.

Following your *[Surgery]*, Dr. *[Doctor]* has set up [Frequency] check-ins...

*Reply YES to begin or NO to skip.*
```

4. Reply **YES** from the phone → bot asks 4 questions
5. After answering → check the **Kshema dashboard** — patient status updates live!

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Message not received | Check ngrok is running and URL is correct in Twilio |
| "Not a valid WhatsApp number" | Make sure phone joined sandbox (Step 4) |
| Webhook not firing | Check Twilio Console → Monitor → Logs for errors |
| ngrok URL expired | Restart ngrok, update Twilio webhook URL |
| `TWILIO_ACCOUNT_SID` error | Double-check `.env.local` has no extra spaces |

---

## Going to Production (when ready)

Deploy to **Railway** (easiest):
```bash
npm install -g @railway/cli
railway login
railway init
railway up
```

Then update Twilio webhook to your Railway URL — no more ngrok needed!

---

## How the full flow works

```
Patient registered in Kshema
         ↓
Real WhatsApp sent to patient phone (via Twilio)
         ↓
Patient replies YES → Bot asks 4 questions
         ↓
Answers come back via Twilio webhook → /api/whatsapp/webhook
         ↓
Checkin saved to MongoDB
         ↓
Dashboard status updates LIVE via WebSocket 📊
         ↓
Patient gets summary: "Recovery Score: 78/100 ✅ Status: Stable"
```
