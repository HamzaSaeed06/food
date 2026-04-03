# Foodie - Food Delivery Web Application

## Overview
A multi-role food delivery web application built with vanilla HTML, CSS, and JavaScript, using Firebase as the backend-as-a-service.

## Architecture

### Frontend
- **Languages:** HTML5, CSS3, JavaScript (ES6+)
- **No build system** — static assets served directly
- **Dependencies:** Loaded via CDN (Firebase SDK, Google Fonts)

### Backend/Database
- **Firebase Authentication** — user login/registration
- **Cloud Firestore** — stores users, restaurants, orders, menu items
- **Firebase Storage** — image uploads
- **Cloudinary** — additional image management

### User Roles
- `customer` — browse restaurants, place orders
- `vendor` — manage restaurant and menu
- `rider` — view and fulfill deliveries
- `admin` — platform management

## Project Structure
```
/
├── index.html                 # Landing/homepage
├── login.html                 # Login & registration
├── customer-dashboard.html    # Customer view
├── vendor-dashboard.html      # Vendor/restaurant owner view
├── admin-dashboard.html       # Admin panel
├── rider-dashboard.html       # Delivery rider view
├── restaurant.html            # Restaurant profile & menu
├── cart.html                  # Shopping cart
├── checkout.html              # Payment flow
├── tracking.html              # Real-time order tracking
├── server.js                  # Simple Node.js static file server
├── js/                        # JavaScript modules
│   ├── firebase-config.js     # Firebase initialization
│   ├── auth.js                # Authentication & RBAC
│   ├── utils.js               # Shared helpers
│   ├── cart.js                # Cart (localStorage)
│   └── ...                    # Feature-specific scripts
└── css/                       # Stylesheets
    ├── main.css               # Global styles & variables
    ├── components.css         # Reusable UI elements
    ├── dashboard.css          # Dashboard layouts
    ├── responsive.css         # Media queries
    └── ...                    # Feature-specific styles
```

## Development Server
- Runs via `node server.js` on port 5000
- Serves all static files from the project root
- Workflow: "Start application"

## Deployment
- Configured as a static site deployment
- Public directory: `.` (project root)

## Firebase Configuration
- Project ID: `foodstore-project-49263`
- Config in `js/firebase-config.js`
- Note: Some Firestore queries require composite indexes to be created in the Firebase Console
