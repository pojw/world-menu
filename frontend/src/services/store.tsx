import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type Profile,
  RequestError,
  currencies,
  api,
  type Country,
  type Item,
} from "./api";
import {
  supabase,
  devMode,
  localSession,
  type Session,
  guestKey,
  readGuest,
  detachPendingGuest,
  readLocalSession,
  loadProfile,
} from "./session";
import { Failure } from "../components/Failure";
type Store = {
  countries: Country[];
  token?: string;
  profile?: Profile;
  items: Item[];
  currency: string;
  busy: boolean;
  save: (items: Item[]) => Promise<boolean>;
  choose: (code: string) => void;
  notify: (message: string) => void;
  login: (session: Session) => void;
  logout: () => Promise<void>;
};
const Context = createContext<Store | null>(null);
export const useStore = () => useContext(Context)!;
export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(() =>
    supabase ? undefined : devMode ? readLocalSession() : null,
  );
  const [guest, setGuest] = useState(readGuest);
  const [preference, setPreference] = useState(
    currencies.find((c) => c === localStorage.getItem("wm:currency")) || "USD",
  );
  const [logoutError, setLogoutError] = useState("");
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const cache = useQueryClient();
  const token = session?.token;
  const countries = useQuery({
    queryKey: ["catalog"],
    queryFn: () => api<Country[]>("/catalog"),
  });
  const profileKey = ["profile", session?.userId];
  const me = useQuery({
    queryKey: profileKey,
    enabled: !!session,
    queryFn: () => loadProfile(session!),
    retry: (count, err) =>
      count === 0 && (!(err instanceof RequestError) || err.status >= 500),
  });
  useEffect(() => {
    const auth = supabase?.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT") {
        if (session) detachPendingGuest(session.userId);
        setGuest(readGuest());
        cache.clear();
      }
      setSession(s ? { token: s.access_token, userId: s.user.id } : null);
    });
    return () => auth?.data.subscription.unsubscribe();
  }, [cache, session?.userId]);
  useEffect(() => {
    const t = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(t);
  }, [notice]);
  function login(value: Session) {
    localStorage.setItem(localSession, JSON.stringify(value));
    setSession(value);
  }
  async function logout() {
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
    }
    if (session) detachPendingGuest(session.userId);
    localStorage.removeItem(localSession);
    cache.clear();
    setGuest(readGuest());
    setSession(null);
  }
  async function persist(
    path: string,
    body: { items: Item[] } | { preferred_currency: string },
  ) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      if (token) {
        await api(path, path === "/cart" ? "PUT" : "PATCH", body, token);
        cache.setQueryData(
          profileKey,
          (old: Profile | undefined) => old && { ...old, ...body },
        );
      } else if ("items" in body) {
        localStorage.setItem(guestKey, JSON.stringify(body.items));
        setGuest(body.items);
      } else {
        localStorage.setItem("wm:currency", body.preferred_currency);
        setPreference(body.preferred_currency);
      }
      return true;
    } catch (e) {
      notify("Could not save. " + (e as Error).message);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (countries.error)
    return <Failure error={countries.error} retry={countries.refetch} />;
  if (me.error)
    return (
      <>
        <Failure error={me.error} retry={me.refetch} />
        <button
          className="action m-6"
          onClick={() =>
            logout().catch(() =>
              setLogoutError(
                "Sign-out failed. Check your connection and try again.",
              ),
            )
          }
        >
          Sign out
        </button>
        {logoutError && <p role="alert">{logoutError}</p>}
      </>
    );
  if (session === undefined || countries.isPending || (session && me.isPending))
    return <p className="my-24 text-center">Opening the journal…</p>;
  const profile = session ? me.data : undefined;
  return (
    <Context.Provider
      value={{
        countries: countries.data,
        token,
        profile,
        items: profile?.items ?? guest,
        currency: profile?.preferred_currency ?? preference,
        busy,
        save: (items) => persist("/cart", { items }),
        choose: (preferred_currency) =>
          void persist("/me", { preferred_currency }),
        notify,
        login,
        logout,
      }}
    >
      {profile?.mergeWarning && (
        <p className="p-3 text-center" role="alert">
          {profile.mergeWarning}
        </p>
      )}
      {children}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </Context.Provider>
  );
}
