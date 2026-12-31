import { Link, useLocation, useNavigate } from "react-router-dom";
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../../services/api";
import { devMode, supabase } from "../../services/session";
import { useStore } from "../../services/store";
import { Currency } from "../cart/Cart";
export function Auth() {
  const { profile, logout, login, token, notify } = useStore();
  const cache = useQueryClient();
  async function rename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const username = String(
      new FormData(e.currentTarget).get("username"),
    ).trim();
    if (!username) {
      set("Choose a non-empty display name.");
      return;
    }
    wait(true);
    set("");
    try {
      await api("/me", "PATCH", { username }, token);
      await Promise.all(
        ["profile", "menus"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      );
      notify("Display name saved");
    } catch (error) {
      set((error as Error).message);
    } finally {
      wait(false);
    }
  }
  const register = useLocation().pathname === "/register";
  const nav = useNavigate();
  const [message, set] = useState("");
  const [pending, wait] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    wait(true);
    set("");
    const data = new FormData(e.currentTarget),
      username = String(data.get("username")).trim();
    try {
      if (devMode) {
        const result = await api<{ access_token: string }>(
          "/dev/login",
          "POST",
          { username },
        );
        login({ token: result.access_token, userId: username });
      } else if (supabase) {
        const fields = {
          email: String(data.get("email")),
          password: String(data.get("password")),
        };
        const result = register
          ? await supabase.auth.signUp({
              ...fields,
              options: {
                data: { username },
                emailRedirectTo: location.origin + "/",
              },
            })
          : await supabase.auth.signInWithPassword(fields);
        if (result.error) throw result.error;
        if (!result.data.session)
          return set("Check your email to confirm your account.");
      }
      nav("/account");
    } catch (e) {
      set((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function exit(remove = false) {
    try {
      if (remove) {
        if (
          !confirm("Permanently delete this account, cart and all saved menus?")
        )
          return;
        await api("/me", "DELETE", undefined, token);
      }
      await logout();
      nav("/");
    } catch (e) {
      set((e as Error).message);
    }
  }
  return (
    <section className="narrow account">
      <div className="account-title">
        <div>
          {profile && <p className="byline">Your account</p>}
          <h1>
            {profile ? profile.username : register ? "Register" : "Sign in"}
          </h1>
        </div>
        <span className="stamp" data-country="world" aria-hidden="true" />
      </div>
      {profile ? (
        <>
          <Currency />
          <form className="mb-6" onSubmit={rename} aria-busy={pending}>
            <label>
              Display name
              <input
                required
                name="username"
                autoComplete="nickname"
                aria-describedby="name-note"
                defaultValue={profile.username}
                maxLength={48}
              />
            </label>
            <small id="name-note">
              This name appears on shared menus unless you hide it.
              {devMode && " Your demo login stays the same."}
            </small>
            {message && <p role="alert">{message}</p>}
            <button className="action" disabled={pending}>
              {pending ? "Saving…" : "Save display name"}
            </button>
          </form>
          <div className="account-exit">
            <button className="textlink" onClick={() => exit()}>
              Sign out
            </button>
            <button className="textlink destructive" onClick={() => exit(true)}>
              Delete account
            </button>
          </div>
        </>
      ) : (
        <>
          {!devMode && (
            <p>
              {register
                ? "Create a private collection of menus and choose which ones to share."
                : "Open your saved menus and pick up where you left off."}
            </p>
          )}
          {devMode && import.meta.env.VITE_HAS_HOSTED_CONFIG && (
            <a
              className="textlink"
              href={`http://127.0.0.1:5174/${register ? "register" : "login"}`}
            >
              {register ? "Register with Supabase" : "Sign in with Supabase"}
            </a>
          )}
          {devMode && (
            <p>
              Use a fictional username for this local demo. Anyone with the same
              username can open the account.
            </p>
          )}
          {!devMode && !supabase ? (
            <p>Account access requires Supabase configuration.</p>
          ) : (
            <form onSubmit={submit} aria-busy={pending}>
              {(devMode || register) && (
                <label>
                  Username
                  <input
                    required
                    name="username"
                    autoComplete={devMode ? "username" : "nickname"}
                    minLength={3}
                    maxLength={30}
                  />
                </label>
              )}
              {!devMode && (
                <>
                  <label>
                    Email
                    <input
                      type="email"
                      autoComplete="email"
                      required
                      name="email"
                    />
                  </label>
                  <label>
                    Password
                    <input
                      required
                      minLength={8}
                      autoComplete={
                        register ? "new-password" : "current-password"
                      }
                      type="password"
                      name="password"
                      aria-describedby={register ? "password-note" : undefined}
                    />
                  </label>
                  {register && (
                    <small id="password-note">Use at least 8 characters.</small>
                  )}
                </>
              )}
              {message && <p role="status">{message}</p>}
              <button className="action" disabled={pending}>
                {pending
                  ? register
                    ? "Creating account…"
                    : "Signing in…"
                  : register
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>
          )}
          <div className="account-switch">
            {register ? "Already have an account?" : "New to World Menu?"}
            <Link className="textlink" to={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create account"}
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
