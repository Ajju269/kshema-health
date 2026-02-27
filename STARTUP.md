# Kshema — Quick Start Guide

## Prerequisites
- Node.js 18+
- MongoDB running locally (`mongod`) OR update `MONGODB_URI` in `.env.local` with your Atlas URI

## 1. Install Dependencies
```bash
npm install
```

## 2. Start the App (ONE command)
```bash
npx tsx server.ts
```
> ⚠️ Always use this command — NOT `npm run dev` or `vite` directly.
> The server runs Express (API) + Vite (frontend) together on port **3001**.

## 3. Open in Browser
```
http://localhost:3001
```

## Fixes Applied in This Version
- ✅ Vite proxy added — `/api` calls now correctly reach Express on port 3001
- ✅ WebSocket fixed — real-time dashboard updates now work in dev mode
- ✅ Twilio credentials filled in — WhatsApp messages will send
- ✅ Dashboard token handling improved — no more silent API failures

## Twilio WhatsApp Note
The sandbox number `+14155238886` requires patients to first send  
**"join [sandbox-keyword]"** to that number on WhatsApp before receiving messages.
Check your Twilio console for the exact keyword.
