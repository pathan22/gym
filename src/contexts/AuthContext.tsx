import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  signOut as fbSignOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db, googleProvider } from "../firebase";
import { UserAccount } from "../types/saas";
import {
  ensureUserAccount,
  fetchUserAccount,
  registerGymOwnerProfileViaApi,
} from "../services/gymService";

interface AuthContextValue {
  user: User | null;
  userAccount: UserAccount | null;
  authReady: boolean;
  isSuperAdmin: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<User>;
  registerGymOwnerWithEmail: (name: string, email: string, phone: string, password: string) => Promise<User>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  reloadUser: () => Promise<User | null>;
  refreshUserAccount: () => Promise<UserAccount | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const SUPER_ADMIN_EMAIL = "pathanadil2004@gmail.com";

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || "";
  switch (code) {
    case "auth/operation-not-allowed":
      return "Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Please use Google Sign-In or enable Email/Password in Firebase Console.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Sign in with your password or use Google Sign-In.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email using another sign-in method. Please sign in with your original method (Email/Password or Google).";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. Double-check your credentials or reset your password.";
    case "auth/weak-password":
      return "Password must be at least 6 characters long.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a minute before trying again.";
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before completing.";
    default:
      return (err as { message?: string })?.message || "Authentication failed. Please try again.";
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  const syncUserAccount = useCallback(async (nextUser: User | null) => {
    setUser(nextUser);
    if (nextUser) {
      try {
        // Persist & restore customer/owner profile immediately on sign-in/signup/refresh
        const account = await ensureUserAccount(
          nextUser.uid,
          nextUser.displayName || nextUser.email?.split("@")[0] || "Member",
          nextUser.email || "",
          nextUser.photoURL || ""
        );
        setUserAccount(account);

        let superCheck =
          Boolean(nextUser.emailVerified) && nextUser.email === SUPER_ADMIN_EMAIL;
        if (!superCheck) {
          try {
            const adminDoc = await getDoc(doc(db, "platformAdmins", nextUser.uid));
            superCheck = adminDoc.exists();
          } catch {
            superCheck = false;
          }
        }
        setIsSuperAdmin(superCheck);
      } catch (err) {
        console.error("Auth profile sync error:", err);
      }
    } else {
      setUserAccount(null);
      setIsSuperAdmin(false);
    }
    setAuthReady(true);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      syncUserAccount(nextUser);
    });
    return unsub;
  }, [syncUserAccount]);

  const signInWithGoogle = async () => {
    const res = await signInWithPopup(auth, googleProvider);
    await syncUserAccount(res.user);
    return res.user;
  };

  const signInWithEmail = async (email: string, password: string) => {
    const res = await signInWithEmailAndPassword(auth, email.trim(), password);
    await syncUserAccount(res.user);
    return res.user;
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = name.trim().slice(0, 120) || email.split("@")[0] || "Member";
    await updateProfile(res.user, { displayName: cleanName });
    try {
      await ensureUserAccount(res.user.uid, cleanName, res.user.email || email.trim(), res.user.photoURL || "");
    } catch (err) {
      console.error("Initial profile creation error:", err);
    }
    try {
      await sendEmailVerification(res.user);
    } catch {
      // Verification email is optional for customer portal usage
    }
    await syncUserAccount(res.user);
    return res.user;
  };

  const registerGymOwnerWithEmail = async (
    name: string,
    email: string,
    phone: string,
    password: string
  ) => {
    const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = name.trim().slice(0, 120) || email.split("@")[0] || "Gym Owner";
    await updateProfile(res.user, { displayName: cleanName });
    await registerGymOwnerProfileViaApi({
      name: cleanName,
      email: res.user.email || email.trim(),
      phone: phone.trim(),
    });
    try {
      await sendEmailVerification(res.user);
    } catch {
      // Verification email is optional during onboarding
    }
    await syncUserAccount(res.user);
    return res.user;
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const reloadUser = async () => {
    if (!auth.currentUser) return null;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    await syncUserAccount(refreshed);
    return refreshed;
  };

  const refreshUserAccount = async () => {
    if (!auth.currentUser) return null;
    const acc = await fetchUserAccount(auth.currentUser.uid);
    setUserAccount(acc);
    return acc;
  };

  const signOut = async () => {
    await fbSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userAccount,
        authReady,
        isSuperAdmin,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        registerGymOwnerWithEmail,
        resetPassword,
        resendVerificationEmail,
        reloadUser,
        refreshUserAccount,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
