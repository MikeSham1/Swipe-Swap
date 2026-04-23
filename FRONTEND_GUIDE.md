# Frontend Implementation Guide

This document describes the frontend structure and the data models needed for backend integration.

## Pages Overview

### 1. Landing Page (`index.html`)
- **Purpose**: Welcome page with feature showcase
- **Actions**: Navigate to browse, search, or create listing
- **Authentication**: None required

### 2. Login/Sign Up Page (`login.html`)
- **Purpose**: Combined user authentication and registration with tabs
- **Features**:
  - Tab switching between Login and Sign Up
  - Smooth transitions
  - Shared validation
- **Login Form Fields**: 
  - Email (UCLA email required)
  - Password
  - Remember me checkbox
- **Sign Up Form Fields**:
  - First name, last name
  - UCLA email
  - UCLA UID (optional)
  - Password, confirm password
  - Phone number (optional)
  - Terms acceptance
  - Notification preferences
- **Actions**: Submit login, submit registration, forgot password, switch tabs

### 3. Browse Listings (`listings.html`)
- **Purpose**: View all available swipe listings
- **Features**:
  - Grid display of listings
  - Buy Now and Auction types
  - Seller ratings
  - Quick action buttons
- **Actions**: Buy now, place bid, message seller, view details

### 4. Search Page (`search.html`)
- **Purpose**: Advanced filtering and search
- **Filters**:
  - Text search
  - Dining hall selection
  - Listing type (Buy Now/Auction)
  - Date and time range
  - Price range (min/max)
  - Minimum seller rating
  - Sort options
- **Actions**: Apply filters, clear filters, view results

### 5. Create Listing (`create-listing.html`)
- **Purpose**: Post new swipe for sale
- **Form Fields**:
  - Listing type (Buy Now/Auction)
  - Dining hall
  - Date and meal period
  - Time range (start/end)
  - Price (for Buy Now) or current bid (for auctions)
  - Reserve price (auction only)
  - Quantity of swipes
  - Description
  - Payment methods (Venmo/Zelle/Cash)
  - Meetup location
- **Dynamic Behavior**: Form changes based on listing type selection
- **Actions**: Create listing, cancel

### 6. My Account (`my account.html`)
- **Purpose**: User dashboard and profile management
- **Sections**:
  - Profile header with avatar and rating
  - Account stats (listings, swipes, transactions, rating)
  - Active listings (with edit/delete)
  - Transaction history
  - Account settings
- **Actions**: Edit/delete listings, view transactions, manage account

## Data Models for Backend

### User
```javascript
{
  id: string,
  firstName: string,
  lastName: string,
  email: string, // UCLA email
  uid: string, // UCLA UID (optional)
  phone: string, // optional
  rating: number, // 0-5
  totalTransactions: number,
  createdAt: timestamp,
  verifiedEmail: boolean
}
```

### Listing
```javascript
{
  id: string,
  sellerId: string,
  type: "buynow" | "auction",
  diningHall: string,
  date: date,
  mealPeriod: string,
  startTime: time,
  endTime: time,
  price: number, // for buy now
  currentBid: number, // for auction, starts at 0
  reservePrice: number, // optional, for auction
  quantity: number,
  description: string,
  paymentMethods: string[], // ["venmo", "zelle", "cash"]
  meetupLocation: string,
  status: "active" | "sold" | "expired" | "cancelled",
  bidCount: number, // for auctions
  createdAt: timestamp,
  expiresAt: timestamp // for auctions
}
```

### Transaction
```javascript
{
  id: string,
  listingId: string,
  buyerId: string,
  sellerId: string,
  amount: number,
  date: timestamp,
  status: "pending" | "completed" | "cancelled",
  meetupLocation: string,
  paymentMethod: string
}
```

### Bid (for auctions)
```javascript
{
  id: string,
  listingId: string,
  bidderId: string,
  amount: number,
  timestamp: timestamp
}
```

### Rating
```javascript
{
  id: string,
  transactionId: string,
  fromUserId: string,
  toUserId: string,
  rating: number, // 1-5
  comment: string,
  timestamp: timestamp
}
```

### Message
```javascript
{
  id: string,
  listingId: string,
  senderId: string,
  receiverId: string,
  content: string,
  timestamp: timestamp,
  read: boolean
}
```

## API Endpoints Needed

### Authentication
- `POST /api/auth/register` - Create new user account
- `POST /api/auth/login` - Authenticate user
- `POST /api/auth/logout` - End user session
- `POST /api/auth/verify-email` - Verify UCLA email
- `POST /api/auth/forgot-password` - Password reset request

### Listings
- `GET /api/listings` - Get all listings (with query params for filtering)
- `GET /api/listings/:id` - Get specific listing
- `POST /api/listings` - Create new listing
- `PUT /api/listings/:id` - Update listing
- `DELETE /api/listings/:id` - Delete listing
- `GET /api/listings/search` - Advanced search with filters

### Bids (for auctions)
- `GET /api/listings/:id/bids` - Get all bids for a listing
- `POST /api/listings/:id/bids` - Place a bid

### Transactions
- `POST /api/transactions` - Create transaction (purchase)
- `GET /api/transactions/user/:userId` - Get user's transactions
- `PUT /api/transactions/:id` - Update transaction status

### Users
- `GET /api/users/:id` - Get user profile
- `PUT /api/users/:id` - Update user profile
- `DELETE /api/users/:id` - Delete user account
- `GET /api/users/:id/stats` - Get user statistics

### Ratings
- `POST /api/ratings` - Submit rating
- `GET /api/ratings/user/:userId` - Get ratings for user

### Messages
- `GET /api/messages` - Get user's messages
- `POST /api/messages` - Send message
- `PUT /api/messages/:id/read` - Mark message as read

## Frontend-Backend Integration Notes

1. **Authentication**: Implement JWT or session-based auth. Store token in localStorage or httpOnly cookie.

2. **Form Submissions**: All forms should POST to respective API endpoints with JSON payloads.

3. **Real-time Updates**: Consider WebSocket connection for:
   - Live auction bid updates
   - Real-time messaging
   - Notification system

4. **Image Uploads**: May want to add profile pictures and listing images in the future.

5. **Payment Integration**: Integrate with Venmo/Zelle APIs or display payment handles.

6. **Email Verification**: Send verification email upon registration with unique token.

7. **Search/Filter**: Backend should handle all filtering logic efficiently with proper database indexing.

8. **Pagination**: Implement for listings and search results (currently showing page controls in UI).

## Converting to React

When converting these pages to React:

1. Create components:
   - `Navbar` - Reusable navigation
   - `ListingCard` - Individual listing display
   - `SearchFilters` - Search filter form
   - `UserStats` - Account statistics display
   - `TransactionItem` - Transaction history item

2. Use React Router for navigation

3. Implement Context API or Redux for:
   - User authentication state
   - Current user data
   - Shopping cart (if applicable)

4. Use React hooks:
   - `useState` for form inputs
   - `useEffect` for data fetching
   - `useContext` for global state
   - Custom hooks for API calls

5. Add form validation with libraries like `react-hook-form` or `formik`

6. Implement error handling and loading states

## Styling Notes

The current CSS uses CSS custom properties (variables) for consistent theming:
- `--ucla-blue`: Primary brand color
- `--ucla-gold`: Secondary brand color
- `--dark-blue`: Dark variant
- Other utility colors defined in `:root`

These should be maintained when converting to React (can use CSS-in-JS or keep external stylesheet).
