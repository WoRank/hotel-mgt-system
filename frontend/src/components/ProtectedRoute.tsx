import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { currentUser } from "../lib/auth";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  if (!currentUser()) return <Navigate to="/login" replace />;
  return <>{children}</>;
}