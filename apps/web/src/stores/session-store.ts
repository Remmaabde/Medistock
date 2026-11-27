"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CalendarMode, Locale } from "@/lib/ethiopia";

export interface SessionContext {
  sub: string;
  email: string;
  tenantId: string;
  role: string;
  permissions: string[];
  hasAllBranchAccess: boolean;
  allowedBranchIds: string[];
  activeBranchId: string | null;
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  isVerified?: boolean;
  mustChangePassword?: boolean;
}

export interface AvailableTenant {
  tenantId: string;
  role: string;
  hasAllBranchAccess: boolean;
  allowedBranchIds: string[];
}

interface SessionState {
  accessToken: string | null;
  refreshToken: string | null;
  user: SessionUser | null;
  context: SessionContext | null;
  availableTenants: AvailableTenant[];
  locale: Locale;
  calendarMode: CalendarMode;
  setSession: (payload: {
    accessToken: string;
    refreshToken: string;
    user?: SessionUser;
    context: SessionContext;
    availableTenants?: AvailableTenant[];
  }) => void;
  updateTokens: (payload: {
    accessToken: string;
    refreshToken: string;
    context: SessionContext;
  }) => void;
  setLocale: (locale: Locale) => void;
  setCalendarMode: (mode: CalendarMode) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      context: null,
      availableTenants: [],
      locale: "en",
      calendarMode: "DUAL",
      setSession: (payload) =>
        set((state) => ({
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
          user: payload.user ?? state.user,
          context: payload.context,
          availableTenants: payload.availableTenants ?? state.availableTenants,
        })),
      updateTokens: (payload) =>
        set({
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
          context: payload.context,
        }),
      setLocale: (locale) => set({ locale }),
      setCalendarMode: (calendarMode) => set({ calendarMode }),
      clearSession: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          context: null,
          availableTenants: [],
        }),
    }),
    {
      name: "medistock-session-v1",
    },
  ),
);
