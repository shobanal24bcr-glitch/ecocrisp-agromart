# Getting the AI Plant Doctor chatbot working

Your code was already correct — the chatbot only showed "temporarily
unavailable" because no real `.env` file existed in `backend/` (only the
`.env.example` template). I've added real `backend/.env` and
`frontend/.env` files for you. **One step is still yours to do:**

## The one thing you must add: your Gemini API key

1. Go to https://aistudio.google.com/apikey and sign in with a Google account.
2. Click "Create API key" — a free tier is available, no billing required
   to get started.
3. Open `backend/.env` and replace this line:
   ```
   GEMINI_API_KEY=your-gemini-api-key
   ```
   with your real key, e.g.:
   ```
   GEMINI_API_KEY=AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```

That single change is what turns the chatbot on.

## Other placeholders in backend/.env (optional, fill in if you use them)

- `SMTP_USER` / `SMTP_PASS` — needed for order confirmation emails (Gmail
  App Password, not your normal password).
- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` —
  needed for online payments.
- `JWT_SECRET` — already filled in with a secure random value, no action
  needed.
- `MONGO_URI` — already set to a local MongoDB instance. Make sure MongoDB
  Community Server is installed and running before starting the backend.

## Running it every day

```bash
# Terminal 1 — backend
cd backend
npm install     # first time only
npm run dev

# Terminal 2 — frontend
cd frontend
npm install     # first time only
npm run dev
```

Then open http://localhost:3000. The chatbot widget calls
`GET /api/chatbot/status` on load — once `GEMINI_API_KEY` is set and the
backend is restarted, it will report itself as available and both text
Q&A and photo-based disease diagnosis will work.

## Making it available "every day" without keeping your laptop on

Right now this only runs while your own machine has both servers running
on localhost. To have it always-on for real customers, you'll eventually
need to:
1. Deploy `backend/` to a host (Render, Railway, a VPS, etc.) with the
   same `.env` variables set in that host's environment settings.
2. Deploy `frontend/` (e.g. Vercel, Netlify) with `VITE_API_URL` pointing
   at your deployed backend's public URL.
3. Use a hosted MongoDB (note: your current `.env.example` intentionally
   blocks Atlas — you'd need to revisit that restriction for production
   hosting, or self-host MongoDB on your server).

Happy to help with deployment when you're ready — just ask.
