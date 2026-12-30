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
              options: { data: { username } },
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
    <section className="narrow max-w-md">
      {profile ? (
        <>
          <p className="label">Your account</p>
          <h1>{profile.username}</h1>
          <Currency />
          <form className="mb-6" onSubmit={rename}>
            <label>
              Display name
              <input
                required
                name="username"
                defaultValue={profile.username}
                maxLength={48}
              />
            </label>
            <small>
              {devMode ? "Your demo login stays the same. " : ""}Visible on
              shared menus unless you hide your username.
            </small>
            <button className="action" disabled={pending}>
              Save display name
            </button>
          </form>
          <p>
            <button className="action" onClick={() => exit()}>
              Sign out
            </button>
          </p>
          <button className="textlink" onClick={() => exit(true)}>
            Delete account
          </button>
        </>
      ) : (
        <>
          <h1>{register ? "Register" : "Sign in"}</h1>
          {devMode && (
            <p>
              Local demo only. Use a fictional username. Anyone using the same
              name can open this demo account.
            </p>
          )}
          {!devMode && !supabase ? (
            <p>Account access requires Supabase configuration.</p>
          ) : (
            <form onSubmit={submit}>
              {(devMode || register) && (
                <label>
                  Username
                  <input
                    required
                    name="username"
                    minLength={3}
                    maxLength={30}
                  />
                </label>
              )}
              {!devMode && (
                <>
                  <label>
                    Email
                    <input type="email" required name="email" />
                  </label>
                  <label>
                    Password
                    <input
                      required
                      minLength={8}
                      type="password"
                      name="password"
                    />
                  </label>
                </>
              )}
              <button className="action" disabled={pending}>
                {register ? "Create account" : "Sign in"}
              </button>
            </form>
          )}
          <Link
            className="textlink mt-6"
            to={register ? "/login" : "/register"}
          >
            {register ? "Sign in" : "Create account"}
          </Link>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
