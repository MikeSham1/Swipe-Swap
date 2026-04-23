import { createContext, useContext, useState, useCallback } from "react";

const AuthContext = createContext(null);

function loadUser() {
  const json = localStorage.getItem("swipeswap_user");
  return json ? JSON.parse(json) : null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadUser);
  const [token, setTokenState] = useState(
    () => localStorage.getItem("swipeswap_token") || null
  );

  const login = useCallback((userData, tokenStr) => {
    localStorage.setItem("swipeswap_user", JSON.stringify(userData));
    localStorage.setItem("swipeswap_token", tokenStr);
    setUser(userData);
    setTokenState(tokenStr);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("swipeswap_user");
    localStorage.removeItem("swipeswap_token");
    setUser(null);
    setTokenState(null);
  }, []);

  const updateUser = useCallback((updates) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...updates };
      localStorage.setItem("swipeswap_user", JSON.stringify(next));
      return next;
    });
  }, []);

  const isAuthenticated = !!token;

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
