import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./components/Toast";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Listings from "./pages/Listings";
import ListingDetails from "./pages/ListingDetails";
import Search from "./pages/Search";
import CreateListing from "./pages/CreateListing";
import Account from "./pages/Account";
import AccountListings from "./pages/AccountListings";
import AccountBids from "./pages/AccountBids";
import AccountTransactions from "./pages/AccountTransactions";
import Messages from "./pages/Messages";
import Conversation from "./pages/Conversation";
import Menu from "./pages/Menu";

function HomeOrBrowse() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/listings" replace /> : <Home />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Navbar />
          <Routes>
            <Route path="/" element={<HomeOrBrowse />} />
            <Route path="/login" element={<Login />} />
            <Route path="/listings" element={<ProtectedRoute><Listings /></ProtectedRoute>} />
            <Route path="/listings/:id" element={<ProtectedRoute><ListingDetails /></ProtectedRoute>} />
            <Route path="/search" element={<ProtectedRoute><Search /></ProtectedRoute>} />
            <Route path="/create-listing" element={<ProtectedRoute><CreateListing /></ProtectedRoute>} />
            <Route path="/menu" element={<ProtectedRoute><Menu /></ProtectedRoute>} />
            <Route path="/account" element={<ProtectedRoute><Account /></ProtectedRoute>} />
            <Route path="/account/listings" element={<ProtectedRoute><AccountListings /></ProtectedRoute>} />
            <Route path="/account/bids" element={<ProtectedRoute><AccountBids /></ProtectedRoute>} />
            <Route path="/account/transactions" element={<ProtectedRoute><AccountTransactions /></ProtectedRoute>} />
<Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
<Route path="/messages/:channelId" element={<ProtectedRoute><Conversation /></ProtectedRoute>} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
