# Authentication System

## Overview

The app now has a working authentication system that restricts access to protected pages. Users must create an account or log in to access listings, search, create listings, and their account dashboard.

## How It Works

### Public Pages (No Login Required)
- **Homepage** (`index.html`) - Shows different content based on auth state
- **Login/Sign Up** (`login.html`) - Combined authentication page with tabs

### Protected Pages (Login Required)
- **Browse Listings** (`listings.html`)
- **Search** (`search.html`)
- **Create Listing** (`create-listing.html`)
- **My Account** (`my account.html`)

If you try to access a protected page without being logged in, you'll be automatically redirected to the login page.

## Demo Mode

This is a frontend demo using localStorage for authentication. In production, this would be replaced with a proper backend authentication system.

### To Login (Demo)
1. Go to the login/sign up page (`login.html`)
2. Make sure you're on the **Login** tab
3. Enter **any email ending in @ucla.edu** (e.g., `test@ucla.edu`)
4. Enter **any password**
5. Click "Login"

The system will:
- Validate the email format (@ucla.edu required)
- Create a demo user session
- Store it in browser localStorage
- Redirect you to the listings page

### To Register (Demo)
1. Go to the login/sign up page (`login.html`)
2. Click the **Sign Up** tab to switch forms
3. Fill out the form with:
   - First and Last name
   - **Email ending in @ucla.edu**
   - Password (minimum 8 characters)
   - Confirm password (must match)
4. Click "Create Account"

The system will:
- Validate all inputs
- Require UCLA email (@ucla.edu)
- Validate password length and match
- Create a new user in localStorage
- Redirect you to listings page

### To Logout
Click "Logout" in the navigation bar. This will:
- Clear your session from localStorage
- Redirect you to the homepage
- Show the public (non-authenticated) view

## Technical Implementation

### Files
- **`src/auth.js`** - Core authentication logic
  - `isAuthenticated()` - Check if user is logged in
  - `getCurrentUser()` - Get current user data
  - `login()` - Handle login
  - `register()` - Handle registration
  - `logout()` - Handle logout
  - `requireAuth()` - Protect pages (redirect if not logged in)
  - `updateNavbar()` - Show different nav links based on auth state

### How Pages Are Protected

Each protected page includes:
```html
<script src="./auth.js"></script>
<script>requireAuth();</script>
```

The `requireAuth()` function checks if the user is authenticated. If not, it saves the intended destination and redirects to login. After successful login, the user is redirected back to their intended page.

### User Data Storage

User data is stored in localStorage as JSON:
```javascript
{
  id: "unique-id",
  firstName: "John",
  lastName: "Bruin",
  email: "johnbruin@ucla.edu",
  rating: 4.8,
  totalTransactions: 48,
  activeListings: 12,
  availableSwipes: 8
}
```

### Dynamic Features

1. **Navigation Changes**
   - **Not Logged In**: Shows Home, Login / Sign Up
   - **Logged In**: Shows Home, Browse Swipes, Search, My Account, Logout

2. **Homepage Changes**
   - **Not Logged In**: Call-to-action button for "Login / Sign Up"
   - **Logged In**: Action cards to browse, sell, search

3. **Combined Auth Page**
   - Tab switching between Login and Sign Up forms
   - Forms use different field IDs to avoid conflicts
   - Smooth transitions between tabs
   - Shared validation logic

4. **My Account Page**
   - Displays actual user data from localStorage
   - Shows user's initials in avatar
   - Calculates star rating display
   - Shows transaction count and statistics

## Production Considerations

When integrating with a real backend:

1. **Replace localStorage with JWT tokens**
   ```javascript
   // Store token after login
   localStorage.setItem('auth_token', jwtToken);
   
   // Include in API requests
   headers: {
     'Authorization': `Bearer ${token}`
   }
   ```

2. **Server-side validation**
   - Validate UCLA email with actual UCLA directory
   - Hash passwords with bcrypt
   - Implement rate limiting
   - Add CSRF protection

3. **Session management**
   - Set token expiration (e.g., 24 hours)
   - Implement refresh tokens
   - Handle token renewal
   - Secure logout (invalidate server-side)

4. **Email verification**
   - Send verification email to @ucla.edu address
   - Require email confirmation before full access
   - Implement forgot password flow

5. **Security improvements**
   - HTTPS only
   - httpOnly cookies for tokens
   - Implement OAuth with UCLA SSO
   - Add two-factor authentication option

## API Endpoints Needed

For backend integration, implement these endpoints:

```
POST /api/auth/register
- Body: { firstName, lastName, email, password }
- Returns: { user, token }

POST /api/auth/login  
- Body: { email, password }
- Returns: { user, token }

POST /api/auth/logout
- Headers: { Authorization: Bearer <token> }
- Returns: { success: true }

GET /api/auth/me
- Headers: { Authorization: Bearer <token> }
- Returns: { user }

POST /api/auth/verify-email
- Body: { token }
- Returns: { success: true }

POST /api/auth/forgot-password
- Body: { email }
- Returns: { success: true }

POST /api/auth/reset-password
- Body: { token, newPassword }
- Returns: { success: true }
```

## Testing the Authentication

1. **Test Login Flow**
   - Try accessing a protected page directly → Should redirect to login
   - Login with @ucla.edu email → Should redirect back to intended page
   - Check that navigation updates to show logged-in state

2. **Test Registration Flow**
   - Try registering with non-UCLA email → Should show error
   - Try mismatched passwords → Should show error
   - Register successfully → Should create account and log in

3. **Test Logout Flow**
   - Click logout → Should clear session and return to homepage
   - Try accessing protected page → Should redirect to login

4. **Test Session Persistence**
   - Login → Refresh page → Should still be logged in
   - Navigate between pages → Session should persist
   - Close and reopen browser → Session should persist (until logout)

5. **Test My Account Page**
   - Login with different names → Should show correct user info
   - Check avatar shows correct initials
   - Verify email displays correctly

## Limitations of Current Implementation

- No actual password hashing (demo only)
- No server-side validation
- Data only stored locally (not synced)
- Anyone can login with any @ucla.edu email
- No email verification
- No password recovery
- Sessions don't expire automatically

All of these would be handled by proper backend authentication in production.
