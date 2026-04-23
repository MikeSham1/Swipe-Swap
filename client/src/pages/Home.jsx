import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuctionChart from "../components/AuctionChart";

export default function Home() {
  const { isAuthenticated } = useAuth();

  return (
    <>
      <section className="hero">
        <div className="hero-orb hero-orb--blue" />
        <div className="hero-orb hero-orb--gold" />

        <div className="hero-brand-row">
          <div className="hero-badge">
            <span>&#x1f43b;</span> Built by Bruins, for Bruins
          </div>
        </div>

        <h1>Buy &amp; Sell Meal Swipes</h1>
        <p>
          The trusted marketplace for UCLA students to exchange meal swipes
          safely, securely, and instantly.
        </p>
        {!isAuthenticated && (
          <Link
            to="/login"
            className="btn btn-primary"
            style={{ padding: "0.85rem 2.5rem", fontSize: "1rem" }}
          >
            Get Started
          </Link>
        )}
      </section>

      <div className="container">
        {isAuthenticated && (
          <div className="action-cards">
            <Link to="/listings" className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="card-icon">
                <svg viewBox="0 0 48 48" width="40" height="40" fill="none">
                  <rect x="6" y="12" width="36" height="26" rx="4" stroke="var(--ucla-blue-bright)" strokeWidth="2"/>
                  <path d="M6 20h36" stroke="var(--ucla-blue-bright)" strokeWidth="2"/>
                  <circle cx="33" cy="31" r="3" stroke="var(--ucla-gold)" strokeWidth="1.5"/>
                  <circle cx="38" cy="31" r="3" stroke="var(--ucla-gold)" strokeWidth="1.5" opacity="0.5"/>
                  <path d="M12 28h10" stroke="var(--ucla-blue-bright)" strokeWidth="1.5" strokeLinecap="round" opacity="0.5"/>
                </svg>
              </div>
              <h2>Buy Swipes</h2>
              <p>Browse available meal swipes from students with extras. Filter by dining hall, time, and price per swipe.</p>
              <span className="btn btn-primary">Browse Listings</span>
            </Link>

            <Link to="/create-listing" className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="card-icon">
                <svg viewBox="0 0 48 48" width="40" height="40" fill="none">
                  <path d="M24 6v36" stroke="var(--ucla-gold)" strokeWidth="2" strokeLinecap="round"/>
                  <path d="M30 12h-9a5 5 0 0 0 0 10h6a5 5 0 0 1 0 10h-11" stroke="var(--ucla-gold)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <circle cx="24" cy="24" r="20" stroke="var(--ucla-gold)" strokeWidth="1.5" opacity="0.2"/>
                  <path d="M8 16l4 2m24-2l4-2M8 32l4-2m24 2l4 2" stroke="var(--ucla-gold)" strokeWidth="1" strokeLinecap="round" opacity="0.3"/>
                </svg>
              </div>
              <h2>Sell Swipes</h2>
              <p>Have extra meal swipes? Post them for sale with Buy Now pricing or start an auction.</p>
              <span className="btn btn-secondary">Create Listing</span>
            </Link>

            <Link to="/search" className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="card-icon">
                <svg viewBox="0 0 48 48" width="40" height="40" fill="none">
                  <circle cx="20" cy="20" r="12" stroke="var(--ucla-blue-bright)" strokeWidth="2"/>
                  <path d="M30 30l10 10" stroke="var(--ucla-blue-bright)" strokeWidth="2.5" strokeLinecap="round"/>
                  <path d="M15 18h10m-8 4h6" stroke="var(--ucla-gold)" strokeWidth="1.5" strokeLinecap="round" opacity="0.6"/>
                  <circle cx="20" cy="20" r="16" stroke="var(--ucla-blue-bright)" strokeWidth="0.8" opacity="0.15" strokeDasharray="3 3"/>
                </svg>
              </div>
              <h2>Advanced Search</h2>
              <p>Find the perfect swipe deal with filters for location, time, price per swipe, and seller reputation.</p>
              <span className="btn btn-primary">Search Now</span>
            </Link>
          </div>
        )}

        <div className="cta-banner" style={{ marginTop: isAuthenticated ? "2rem" : "0" }}>
          <h2>Live Auctions</h2>
          <p>
            Don't just buy at a fixed price &mdash; bid on swipes auction-style
            and score the best deals. Set your price, place your bid, and let
            the market decide.
          </p>
          <AuctionChart />
          {isAuthenticated ? (
            <Link to="/listings" className="btn btn-secondary">
              Browse Auctions
            </Link>
          ) : (
            <Link to="/login" className="btn btn-secondary">
              Sign Up to Start Bidding
            </Link>
          )}
        </div>

        <div style={{ marginTop: "3rem" }}>
          <div className="section-header section-header--plain" style={{ justifyContent: "center" }}>
            <h2 style={{ justifyContent: "center" }}>Why Bruin Swipe Swap?</h2>
          </div>
          <div className="feature-grid" style={{ marginTop: "1.5rem" }}>
            <div className="feature-card">
              <div className="feature-icon">
                🔒
              </div>
              <h3>Secure &amp; Verified</h3>
              <p>UCLA email verification required for all accounts</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon feature-icon--stars">
                <svg viewBox="0 0 120 24" width="120" height="24" aria-hidden="true">
                  <g fill="var(--ucla-gold)">
                    {/* outer left - smallest */}
                    <path
                      d="M12 1.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 14.9 6.8 17.5l1-5.8-4.2-4.1 5.8-.8L12 1.5z"
                      transform="translate(12 12) scale(0.9) translate(-12 -12)"
                    />
                    {/* inner left - medium */}
                    <path
                      d="M36 1.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L36 14.9 30.8 17.5l1-5.8-4.2-4.1 5.8-.8L36 1.5z"
                      transform="translate(36 12) scale(1.05) translate(-36 -12)"
                    />
                    {/* center - largest */}
                    <path
                      d="M60 1.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L60 14.9 54.8 17.5l1-5.8-4.2-4.1 5.8-.8L60 1.5z"
                      transform="translate(60 12) scale(1.2) translate(-60 -12)"
                    />
                    {/* inner right - medium */}
                    <path
                      d="M84 1.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L84 14.9 78.8 17.5l1-5.8-4.2-4.1 5.8-.8L84 1.5z"
                      transform="translate(84 12) scale(1.05) translate(-84 -12)"
                    />
                    {/* outer right - smallest */}
                    <path
                      d="M108 1.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.6-5.2 2.6 1-5.8-4.2-4.1 5.8-.8 2.6-5.3z"
                      transform="translate(108 12) scale(0.9) translate(-108 -12)"
                    />
                  </g>
                </svg>
              </div>
              <h3>Reputation System</h3>
              <p>Rate transactions and build trusted profiles</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">
                💬
              </div>
              <h3>Direct Messaging</h3>
              <p>Chat securely with buyers and sellers</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon feature-icon--paddles">
                $
              </div>
              <h3>Auction &amp; Buy Now</h3>
              <p>Set a fixed price per swipe or let buyers compete with live bidding</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
