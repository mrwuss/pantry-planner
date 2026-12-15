# Pantry Planner

Personal Android-friendly PWA for photo-based pantry & deep-freezer tracking, strictly slow-cooker weekly meal planning, and Friday Walmart Sparky / Aldi grocery pickup lists.

## First-Time Setup (4 Clicks for GitHub Token)

1. Open [Fine-grained personal access tokens](https://github.com/settings/personal-access-tokens/new).
2. Set **Token name** to `pantry-planner-household` and choose an expiration.
3. Under **Repository access**, select **Only select repositories** → `mrwuss/pantry-planner-data`.
4. Under **Repository permissions**, set **Contents** to **Read and write** (leave everything else as No access) and click **Generate token**.

Then open `local-phone-setup.html` in `C:\Projects\pantry-planner` on your PC, paste the token, and scan the QR code with Phone #1. Use **Kitchen → Pair 2nd Phone** inside the app to pair the second phone.

## Local Development

```bash
npm install
npm test
npm run build
npm run dev
```
