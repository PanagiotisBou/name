import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { api, getToken, setToken } from "../api/client";

export type User = {
  user_id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

type AuthState = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const t = await getToken();
      if (!t) {
        setUser(null);
        return;
      }
      const r = await api.get("/auth/me");
      setUser(r.data);
    } catch {
      await setToken(null);
      setUser(null);
    }
  }, []);

  const processSessionId = useCallback(async (sid: string) => {
    const r = await api.post("/auth/google/session", { session_id: sid });
    await setToken(r.data.token);
    setUser({
      user_id: r.data.user_id,
      email: r.data.email,
      name: r.data.name,
      picture: r.data.picture,
    });
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        // Handle web redirect with session_id in URL
        if (Platform.OS === "web") {
          const hash = window.location.hash || "";
          const search = window.location.search || "";
          const m =
            hash.match(/session_id=([^&]+)/) || search.match(/session_id=([^&]+)/);
          if (m) {
            await processSessionId(decodeURIComponent(m[1]));
            window.history.replaceState(null, "", window.location.pathname);
            setLoading(false);
            return;
          }
        }
        await refresh();
      } finally {
        setLoading(false);
      }
    })();
  }, [refresh, processSessionId]);

  const login = async (email: string, password: string) => {
    const r = await api.post("/auth/login", { email, password });
    await setToken(r.data.token);
    setUser({
      user_id: r.data.user_id,
      email: r.data.email,
      name: r.data.name,
      picture: r.data.picture,
    });
  };

  const register = async (email: string, password: string, name?: string) => {
    const r = await api.post("/auth/register", { email, password, name });
    await setToken(r.data.token);
    setUser({
      user_id: r.data.user_id,
      email: r.data.email,
      name: r.data.name,
    });
  };

  const loginWithGoogle = async () => {
    let redirectUrl: string;
    if (Platform.OS === "web") {
      redirectUrl = window.location.origin + "/";
      const url = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
      window.location.href = url;
      return;
    }
    redirectUrl = Linking.createURL("auth");
    const url = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    const result = await WebBrowser.openAuthSessionAsync(url, redirectUrl);
    if (result.type !== "success" || !result.url) return;
    const m =
      result.url.match(/[#?&]session_id=([^&]+)/) || result.url.match(/session_id=([^&]+)/);
    if (!m) throw new Error("Google login did not return a session.");
    await processSessionId(decodeURIComponent(m[1]));
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    await setToken(null);
    setUser(null);
  };

  return (
    <AuthCtx.Provider
      value={{ user, loading, login, register, loginWithGoogle, logout, refresh }}
    >
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
