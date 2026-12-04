// Uniform auth state for every backend. The signed-in DocUser comes from
// store.identity() (resolveDocUser). Single-user backends (local) have no
// sign-out; the others "forget this browser's secrets".

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { DocUser, UserRole } from "../core/types";
import type { DataStore, StoreIdentity } from "../data/types";
import type { RuntimeBackendKind } from "../lib/runtimeConfig";

export interface AuthValue {
  backend: RuntimeBackendKind;
  identity: StoreIdentity;
  user: DocUser;
  role: UserRole;
  isAdmin: boolean;
  canSignOut: boolean;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

// The users collection (`.agentdoc/users.json`) may refine the role of
// an identity (matched by email or uid); otherwise the backend's role.
export function resolveDocUser(store: DataStore, identity: StoreIdentity): DocUser {
  let listed: DocUser | undefined;
  try {
    listed = (store.list("users") as unknown as DocUser[]).find(
      (u) => (identity.email && u.email?.toLowerCase() === identity.email.toLowerCase()) || u.id === identity.uid,
    );
  } catch {
    listed = undefined;
  }
  if (listed) return { ...listed };
  return { id: identity.uid, email: identity.email, name: identity.displayName || identity.email || "Admin", role: identity.role };
}

export function AuthProvider({
  backend,
  identity,
  user,
  onSignOut,
  children,
}: {
  backend: RuntimeBackendKind;
  identity: StoreIdentity;
  user: DocUser;
  onSignOut(): Promise<void>;
  children: ReactNode;
}) {
  const value = useMemo<AuthValue>(
    () => ({ backend, identity, user, role: user.role, isAdmin: user.role === "admin", canSignOut: backend !== "local", signOut: onSignOut }),
    [backend, identity, user, onSignOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useAuth outside <AuthProvider>");
  return v;
}
