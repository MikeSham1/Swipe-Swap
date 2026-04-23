# Quick Start Guide

## Viewing the Frontend

To view the pages, simply open any HTML file in your browser:

### Option 1: Direct File Opening
1. Navigate to the `src/` folder
2. Double-click `index.html` to open it in your default browser
3. Use the navigation links to explore other pages

### Option 2: Local Dev (Recommended)
This project is a Node.js app (Express backend + Vite/React frontend). Use the project script:

```bash
# From repo root – starts backend and frontend
npm run bruin-swipe
```

- Backend: http://localhost:3001  
- Frontend: http://localhost:5173  

**Alternative – Node.js static server only:**
```bash
# Install globally (once)
npm install -g http-server

# Run server (e.g. from client/dist after building)
http-server

# Then visit: http://localhost:8080
```

**Using VS Code Live Server Extension:**
1. Install "Live Server" extension in VS Code
2. Right-click on `src/index.html`
3. Select "Open with Live Server"

## Page Navigation Map

```
Landing Page (index.html)
├── Login/Sign Up (login.html) - Combined page with tabs
│   ├── Login Tab
│   └── Sign Up Tab
├── Browse Listings (listings.html)
│   ├── View Details (to be implemented)
│   └── Message Seller (to be implemented)
├── Search (search.html)
│   └── Advanced Filters
├── Create Listing (create-listing.html)
│   ├── Buy Now Form
│   └── Auction Form
└── My Account (my account.html)
    ├── Profile Stats
    ├── Active Listings
    ├── Transaction History
    └── Account Settings
```

## Authentication System

The app now has a working authentication system!

### How to Test
1. Open `src/index.html` - you'll see a public homepage
2. Click "Login / Sign Up"
3. **Switch between tabs** to choose Login or Sign Up
4. **For Login**: Enter any email ending in `@ucla.edu` and any password
5. **For Sign Up**: Fill out the form with a `@ucla.edu` email
6. Once logged in, you can access all pages
7. Click "Logout" in the navbar to log out

### What's Protected
- ✅ **Public Pages**: Homepage, Combined Login/Sign Up page
- 🔒 **Protected Pages**: Browse Listings, Search, Create Listing, My Account

If you try to access a protected page without logging in, you'll be redirected to the login page.

## Features to Explore

### 1. Landing Page
- **When Not Logged In**: Call-to-action to create account or login
- **When Logged In**: Three main action cards (Buy, Sell, Search)
- Feature showcase section with benefits

### 2. Combined Login/Sign Up Page
- **Tab interface** - Click tabs to switch between Login and Sign Up
- Both forms on same page for better UX
- Each form independently validates
- Automatic redirect after authentication

### 3. Browse Listings
- Sample listings with different types (Buy Now/Auction)
- Seller ratings displayed
- Quick filters for listing types

### 4. Search Page
- Comprehensive filter system
- Dining hall selection
- Price range filtering
- Date and time selection
- Seller rating filter
- Sort options

### 5. Create Listing
- Dynamic form that changes based on listing type
- Toggle between "Buy Now" and "Auction" modes
- Watch the form fields change when switching types
- Helpful tips section at bottom

### 6. My Account
- User profile with avatar
- Account statistics cards
- Active listings management
- Transaction history
- Account settings

### 7. Additional Pages
- **Working authentication with tab switching**
- Toggle between Login and Sign Up forms
- Demo mode: Use any @ucla.edu email and password
- UCLA email validation
- Password confirmation and validation
- Automatic redirect after login/signup
- Shows user data in My Account page

## Responsive Design

The site is fully responsive. Try viewing it on:
- Desktop (1200px+)
- Tablet (768px - 1199px)
- Mobile (< 768px)

Or use browser dev tools to test different screen sizes.

## Color Scheme

The design uses UCLA's official colors:
- **Primary Blue**: #2774AE
- **Gold**: #FFD100
- **Dark Blue**: #003B5C

## Current Limitations (Static Frontend)

Since this is a static frontend without backend integration:

1. **Demo Authentication**: Login works with localStorage (any @ucla.edu email accepted)
2. **Sample listing data**: All listings are hardcoded examples
3. **No database**: User data stored in browser localStorage only
4. **No real transactions**: Purchase/bid buttons don't process payments
5. **No API calls**: All data is static HTML (ready for backend integration)

## What DOES Work

✅ **Authentication System**
- Login and registration
- Protected routes (redirect to login if not authenticated)
- Logout functionality
- User data displayed in My Account
- Different navigation based on auth state

✅ **User Sessions**
- Stored in localStorage
- Persists across page refreshes
- Can be cleared with logout

## Next Steps for Development

1. **Set up backend**:
   - Initialize Node.js project
   - Set up Express.js server
   - Configure database (SQLite or PostgreSQL)

2. **Implement authentication**:
   - JWT token system
   - Password hashing (bcrypt)
   - Email verification

3. **Create API endpoints**:
   - Follow the endpoints listed in `FRONTEND_GUIDE.md`

4. **Convert to React**:
   - Set up React project with Vite or Create React App
   - Convert HTML pages to React components
   - Implement React Router
   - Add state management (Context API or Redux)

5. **Connect frontend to backend**:
   - Use fetch or axios for API calls
   - Handle authentication tokens
   - Implement error handling and loading states

6. **Add real-time features**:
   - WebSocket for live auction updates
   - Real-time messaging
   - Notifications

## File Structure

```
UCLA-Swipe-Swap/
├── src/
│   ├── index.html           # Landing page
│   ├── login.html           # Combined Login/Sign Up page with tabs
│   ├── listings.html        # Browse listings
│   ├── search.html          # Advanced search
│   ├── create-listing.html  # Create listing form
│   ├── my account.html      # User dashboard
│   └── auth.js              # Authentication system
├── styles.css               # All styling
├── README.md                # Project overview
├── FRONTEND_GUIDE.md        # Frontend implementation details
├── AUTHENTICATION.md        # Auth system documentation
└── QUICKSTART.md            # This file
```

## Testing Checklist

- [ ] Open each page and verify it loads correctly
- [ ] Click all navigation links to ensure they work
- [ ] Test forms (even though they don't submit)
- [ ] Toggle between Buy Now and Auction on create listing page
- [ ] Apply filters on search page
- [ ] View on mobile, tablet, and desktop sizes
- [ ] Check that all colors follow UCLA branding
- [ ] Verify all interactive elements have hover states

## Questions or Issues?

Refer to:
- `README.md` for project overview
- `FRONTEND_GUIDE.md` for implementation details
- Project proposal PDF for original requirements
