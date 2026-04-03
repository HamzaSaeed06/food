# Food Delivery Web App (Vanilla + Firebase)

This project is a production-style, multi-role Food Delivery web app built with:

- Vanilla **HTML5 / CSS3 / JavaScript (ES6+)** (no frameworks)
- **Firebase**: Authentication + Firestore + Realtime Database + Storage
- **Realtime UX** using Firestore `onSnapshot` listeners

## Setup

1. Create a Firebase project.
2. Enable **Authentication → Email/Password**.
3. Create **Firestore**, **Realtime Database**, and **Storage**.
4. Add a Web App in Firebase console and copy your config.
5. Open `js/firebase-config.js` and paste your Firebase config values.

## Run

This is a static frontend. Use any local server (recommended) so modules and routing behave correctly.

Example (VS Code / Cursor):

- Use a Live Server extension, or
- Run a simple static server and open `index.html`.

## Roles

Users have a role in `users/{uid}` as `role`:
- `customer`, `vendor`, `admin`, `rider`

Dashboards enforce role-based access and redirect unauthorized users.

