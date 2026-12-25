# Voice Khata – Smart Voice Billing & Hisaab

## Put it online (free, about 10 minutes)
The phone microphone needs an https address.

1. Create a free speech key at https://console.groq.com (API Keys). Keep it private.
2. Create a GitHub repository and upload everything in this folder (not the zip itself).
3. At https://vercel.com choose Add New > Project and import the repository.
4. Under Environment Variables add:
   - GROQ_API_KEY = your key
   - APP_PIN = a number of your choice (recommended, so strangers cannot use your key)
5. Deploy, then open the https link on your phone. Enter the PIN under Voice settings.

Check the current free limits and terms of Groq and Vercel before using this for your business.
Vercel's free plan is meant for non-commercial use; a shop may need a paid plan or another Node host.

## Install on the phone
- Android (Chrome): tap Install, or menu > Install app.
- iPhone (Safari): Share > Add to Home Screen.

## Run on a computer
    cp .env.example .env     (put your key in .env)
    npm start                (opens at http://localhost:3000, needs Node 20+)
    npm test                 (voice parser tests)
No packages to install.

## Using another speech service
Any OpenAI-compatible transcription API works: set STT_API_KEY, STT_BASE_URL and STT_MODEL.
Without a key the app falls back to the browser's own speech recognition, where the phone has it.

## How it reads your voice
- The spoken price is the line amount. It is never multiplied by quantity.
- Unclear entries (no price, no name, a rate such as "per kilo") open a confirmation screen.
- A number before a name is read as quantity ("2 samosa 30"). Names containing numbers
  ("5 star") need a manual correction.
- Audio is sent to the speech service to be converted to text. Bills stay on the phone.
- One bill is kept at a time. There is no history or credit (udhaar) ledger yet.

## Check on real phones before relying on it
[ ] Android Chrome: allow mic, say the five test commands
[ ] iPhone Safari, and again from the Home Screen icon
[ ] With shop noise around
[ ] Share on WhatsApp and Share PDF
[ ] Print from the phone
