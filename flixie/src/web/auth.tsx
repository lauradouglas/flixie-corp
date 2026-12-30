import {forgetImport} from './importCheckpoint';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { initializeApp, getApps } from "firebase/app";
import {
  EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, updatePassword,
  getAuth,
  connectAuthEmulator,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  OAuthProvider,
  signOut,
  sendPasswordResetEmail,
  browserLocalPersistence,
  setPersistence,
  type User,
  type Auth,
} from "firebase/auth";
import { FlixieApi, ApiError, type Identity } from "./api";
import { webConfig, type WebConfig } from "./config";
import type { Account, JsonObject } from "./models";
import { clearArticleSelectionsForIdentity } from '../editorial/articleSelection';
import { signupJourney } from './signupJourney';

export interface Session {
  user: Account | null;
  identity: User | null;
  loading: boolean;
  error: string;
  api: FlixieApi;
  local: boolean;
  verifyAccount?: (currentPassword:string, replacement?:string)=>Promise<void>;
  offerImport?: boolean;
  dismissImport?: () => void;
  signIn: (name: string, password: string, intent?: 'log') => Promise<void>;
  join: (email: string, password: string, data: JsonObject, intent?: 'log') => Promise<void>;
  provider: (name: "google" | "apple", mode?: 'signup' | 'sign_in', intent?: 'log') => Promise<void>;
  signOut: () => Promise<void>;
  reset: (email: string) => Promise<void>;
  reloadProfile: () => Promise<void>;
}
export const SessionContext = createContext<Session | null>(null);
export function authMessage(error: unknown, provider?: "google" | "apple"): string {
  const code =
    typeof error === "object" && error && "code" in error
      ? String(error.code)
      : "";
  if (
    [
      "auth/invalid-credential",
      "auth/user-not-found",
      "auth/wrong-password",
      "auth/invalid-login-credentials",
    ].includes(code)
  )
    return provider
      ? `${provider === "apple" ? "Apple" : "Google"} sign-in could not be completed. Please try again.`
      : "Check your email or username and password.";
  if (code === "auth/email-already-in-use")
    return "This email already has an account. Sign in instead.";
  if (code === "auth/weak-password")
    return "Choose a password with at least six characters.";
  if (code === "auth/popup-closed-by-user")
    return "Sign-in was closed. You can try again.";
  if (code === "auth/popup-blocked")
    return "Allow pop-ups for Flixie, then try signing in again.";
  if (code === "auth/account-exists-with-different-credential")
    return "This email already uses another sign-in method. Sign in using that method.";
  if (code === "auth/too-many-requests")
    return "Too many attempts. Wait a moment, then try again.";
  if (
    code === "auth/unauthorized-domain" ||
    code === "auth/operation-not-allowed"
  )
    return "That sign-in option is not available here. Try email and password.";
  if (error instanceof ApiError) return error.message;
  return "We could not sign you in. Please try again.";
}
function firebase(config: WebConfig): Auth | null {
  if (
    !config.firebase.apiKey ||
    !config.firebase.projectId ||
    !config.firebase.appId
  )
    return null;
  const name = config.local ? "flixie-web-local" : "flixie-web";
  const app =
    getApps().find((a) => a.name === name) ??
    initializeApp(config.firebase, name);
  const auth = getAuth(app);
  if (config.local && !auth.emulatorConfig)
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
  return auth;
}
export function AuthProvider({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const config = useMemo(webConfig, []),
    auth = useMemo(() => firebase(config), [config]);
  const [newOwner,setNewOwner] = useState('');
  const [identity, setIdentity] = useState<User | null>(null),
    [user, setUser] = useState<Account | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  // Only the initial restoration may replace the page. Later sign-ins and
  // token changes must leave forms, pending saves and open dialogs mounted.
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!loading) setStarted(true);
  }, [loading]);
  const current = useRef<Identity | null>(null),
    generation = useRef(0),
    lastUid = useRef<string | null>(null);
  const creatingProfile = useRef(false);
  const api = useMemo(
    () => new FlixieApi(config.apiUrl, () => current.current),
    [config.apiUrl],
  );
  const ensureLocal = async () => {
    if (config.local) {
      const response = await fetch(config.apiUrl + "/healthcheck/local", {
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      const body = await response.json();
      if (
        body.mode !== "local" ||
        body.firebaseProjectId !== "demo-flixie-local"
      )
        throw new Error("Local services unavailable");
    }
  };
  const reloadProfile = async () => {
    const active = auth?.currentUser;
    if (!active) return;
    const ticket = ++generation.current;
    current.current = {
      uid: active.uid,
      token: (force) => active.getIdToken(force),
    };
    let profile:Account | null;
    try { profile=await api.profile(active.uid); }
    catch (failure) {
      if(ticket===generation.current && auth?.currentUser?.uid===active.uid){
        setError(failure instanceof ApiError ? failure.message : 'Your profile could not be loaded. Please retry.');
        setLoading(false);
      }
      throw failure;
    }
    if (
      ticket === generation.current &&
      auth?.currentUser?.uid === active.uid
    ) {
      if (profile) signupJourney().profileReady(active.uid, profile.id);
      setUser(profile);
      setError("");
      setLoading(false);
    }
  };
  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    let mounted = true;
    void setPersistence(auth, browserLocalPersistence).catch(() => {});
    const stop = onIdTokenChanged(auth, (active) => {
      if (!mounted) return;
      // Visual hint for the next document only. Never persist account data or
      // use this value for authentication, requests or permissions.
      try {
        if (active) window.localStorage.setItem('flixie-returning', '1');
        else window.localStorage.removeItem('flixie-returning');
      } catch { /* Storage may be disabled. */ }
      const ticket = ++generation.current;
      const changed = lastUid.current !== active?.uid;
      if (lastUid.current !== (active?.uid ?? null)) api.clearPublicReads();
      lastUid.current = active?.uid ?? null;
      if (changed) signupJourney().identityChanged(active?.uid ?? null);
      clearArticleSelectionsForIdentity(active?.uid ?? null);
      current.current = active
        ? { uid: active.uid, token: (force) => active.getIdToken(force) }
        : null;
      setIdentity(active);
      setError("");
      if (changed) setUser(null);
      if (!active) {
        setUser(null);
        setLoading(false);
        return;
      }
      if (changed) setLoading(true);
      void api
        .profile(active.uid)
        .then((profile) => {
          if (mounted && ticket === generation.current && !creatingProfile.current) {
            if (profile) signupJourney().profileReady(active.uid, profile.id);
            setUser(profile);
          }
        })
        .catch((e) => {
          if (mounted && ticket === generation.current)
            setError(
              e instanceof ApiError
                ? e.message
                : "Your profile could not be loaded. Please retry.",
            );
        })
        .finally(() => {
          if (mounted && ticket === generation.current) setLoading(false);
        });
    });
    return () => {
      mounted = false;
      generation.current++;
      current.current = null;
      stop();
    };
  }, [auth, api]);
  const requireAuth = () => {
    if (!auth)
      throw new ApiError(
        "Sign-in is not available right now. Please try again later.",
      );
    return auth;
  };
  const value: Session = {
    user,
    identity,
    loading,
    error,
    api,
    local: config.local,
    offerImport: Boolean(user && user.externalId===newOwner),
    dismissImport: () => setNewOwner(''),
    verifyAccount: async (currentPassword,replacement)=>{
      if(!identity||identity.uid!==user?.externalId)throw Error('Please sign in again.');
      api.assertIdentity(identity.uid);
      try{
        if(identity.providerData.some(p=>p.providerId==='password')&&identity.email) {
          await reauthenticateWithCredential(identity,EmailAuthProvider.credential(identity.email,currentPassword));
        }else{
          const provider=identity.providerData.find(p=>['google.com','apple.com'].includes(p.providerId))?.providerId;
          if(!provider||replacement!==undefined)throw Error('Sign in again.');
          await reauthenticateWithPopup(identity,provider==='google.com'?new GoogleAuthProvider():new OAuthProvider('apple.com'));
        }
        api.assertIdentity(identity.uid);
        if(replacement!==undefined)await updatePassword(identity,replacement);
      }catch(e){throw Error(authMessage(e))}
    },
    reloadProfile,
    signIn: async (name, password, intent) => {
      const journey = signupJourney();
      journey.beginAuth('email','sign_in',intent);
      try {
        const sdk = requireAuth();
        await ensureLocal();
        const email = name.includes("@")
          ? name.trim()
          : await api.usernameEmail(
              name.trim(),
              password,
              config.firebase.apiKey,
            );
        await signInWithEmailAndPassword(sdk, email, password);
      } catch (error) { journey.authFailed(); throw error; }
    },
    join: async (email, password, data, intent) => {
      const journey = signupJourney();
      journey.beginAuth(auth?.currentUser ? journey.getSnapshot().auth?.method ?? 'email' : 'email','signup',intent);
      creatingProfile.current = true;
      try {
        const sdk = requireAuth();
        await ensureLocal();
        const credential =
          sdk.currentUser ??
          (await createUserWithEmailAndPassword(sdk, email.trim(), password))
            .user;
        current.current = {
          uid: credential.uid,
          token: (force) => credential.getIdToken(force),
        };
        if (journey.getSnapshot().auth?.createdUid !== credential.uid) {
          await api.createProfile({ ...data, email:credential.email, termsAccepted:true });
          journey.profileCreated(credential.uid);
          setNewOwner(credential.uid);
        }
        await reloadProfile();
      } catch (error) { journey.authFailed(); throw error; }
      finally { creatingProfile.current = false; }
    },
    provider: async (name, mode = 'sign_in', intent) => {
      const journey = signupJourney();
      journey.beginAuth(name,mode,intent);
      try {
        const sdk = requireAuth();
        if (config.local)
          throw new ApiError("Use the local email and password to test sign-in.");
        // Firebase owns the whole exchange, as in the user-verified Apple flow.
        await signInWithPopup(sdk, name === "google"
          ? new GoogleAuthProvider()
          : new OAuthProvider("apple.com"));
      } catch (error) { journey.authFailed(); throw error; }
    },
    signOut: async () => {
      if(user)forgetImport(user.id);
      setNewOwner('');
      signupJourney().signOut();
      clearArticleSelectionsForIdentity(null);
      generation.current++;
      current.current = null;
      setUser(null);
      setIdentity(null);
      if (auth) await signOut(auth);
    },
    reset: async (email) => {
      await ensureLocal();
      await sendPasswordResetEmail(requireAuth(), email.trim());
    },
  };
  if (fallback && !started && loading) return fallback;
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("AuthProvider is required");
  return value;
}
