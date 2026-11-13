#!/usr/bin/env node
// scripts/set-firebase-claim.js
//
// ONE-TIME script — stamps `role: 'authenticated'` onto a Firebase user.
// This is the ONLY way to make Supabase RLS recognise Firebase users as
// the 'authenticated' role (Firebase ID tokens don't include it by default).
//
// ────────────────────────────────────────────────────────────────────────────
// Prerequisites:
//   1. cd scripts && npm install
//   2. Place serviceAccountKey.json in the PROJECT ROOT (not scripts/).
//      Download from: Firebase Console → Project Settings → Service Accounts
//      → Generate new private key
//   3. node scripts/set-firebase-claim.js <FIREBASE_UID>
//
// After running:
//   - Sign out of the app and sign back in (or call getIdToken(true) in the
//     browser console) to force the new claim into the cached ID token.
//   - The Dashboard page will then show role: 'authenticated' ✅
// ────────────────────────────────────────────────────────────────────────────
//
// SECURITY: This script MUST NOT be committed with real credentials.
//   serviceAccountKey.json is in .gitignore.
//   This script itself is safe to commit — it references the key by path only.

'use strict'

const path = require('path')

// serviceAccountKey.json lives at the project root, one level above scripts/
const SERVICE_ACCOUNT_PATH = path.resolve(__dirname, '..', 'serviceAccountKey.json')

let serviceAccount
try {
  serviceAccount = require(SERVICE_ACCOUNT_PATH)
} catch {
  console.error(`
❌  Could not load serviceAccountKey.json from:
    ${SERVICE_ACCOUNT_PATH}

    Download it from:
    Firebase Console → Project Settings → Service Accounts → Generate new private key
    Save it at the project root as serviceAccountKey.json
  `)
  process.exit(1)
}

const admin = require('firebase-admin')

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
})

const uid = process.argv[2]

if (!uid) {
  console.error(`
Usage: node scripts/set-firebase-claim.js <FIREBASE_UID>

  Where to find your UID:
    1. Sign in to the app
    2. Open the Dashboard page — your UID is shown under "Firebase Identity"
    OR
    1. Firebase Console → Authentication → Users → copy the User UID column
  `)
  process.exit(1)
}

console.log(`Setting role: 'authenticated' on Firebase UID: ${uid} …`)

admin
  .auth()
  .setCustomUserClaims(uid, { role: 'authenticated' })
  .then(() => {
    console.log(`
✅  Done! Custom claim set:
    { "role": "authenticated" }  →  UID: ${uid}

Next step:
    Sign out of the diary app and sign back in (or run the following in the
    browser console while signed in) to force the new claim into the token:

        firebase.auth().currentUser.getIdToken(true)

    Then reload the Dashboard page — it should now show role ✅
    `)
    process.exit(0)
  })
  .catch(err => {
    console.error('❌  Failed to set custom claim:', err.message)
    process.exit(1)
  })
