import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Route,
  Routes,
  NavLink,
  Link,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useLayoutEffect } from "react";
import { ShoppingBag, UserRound, ArrowUpRight } from "lucide-react";
import { StoreProvider, useStore } from "./services/store";
import { Home, About } from "./Home";
import { Book } from "./features/book/Book";
import { Cart } from "./features/cart/Cart";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/fraunces/standard.css";
import "@fontsource-variable/fraunces/wght-italic.css";

import "./styles.css";
const Menus = lazy(() =>
  import("./features/menus/Menus").then(({ Menus }) => ({ default: Menus })),
);
const Auth = lazy(() =>
  import("./features/auth/Auth").then(({ Auth }) => ({ default: Auth })),
);

const client = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: Infinity, refetchOnWindowFocus: false },
  },
});
function App() {
  const { items, profile } = useStore();
  const count = items.reduce((n, i) => n + i.quantity, 0);
  const { pathname } = useLocation();
  const section = pathname.split("/")[1];
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [section]);
  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header>
        <nav aria-label="Main">
          <div>
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/menu">Menu</NavLink>
          </div>
          <Link to="/" className="brand">
            <img src="/world.svg" alt="" width="50" height="40" />
            World Menu
          </Link>
          <div>
            <NavLink to="/explore">Explore</NavLink>
            <NavLink to="/my-menus">My menus</NavLink>
          </div>
        </nav>
        <div className="tools">
          <div className="cart-tool">
            <NavLink to="/cart" aria-label="Cart" aria-describedby="cart-count">
              <ShoppingBag size={21} /> <span className="tool-name">Cart</span>
            </NavLink>
            <span id="cart-count" className="counter">
              {count}
              <span className="sr-only">
                {" "}
                {count === 1 ? "serving" : "servings"}
              </span>
            </span>
          </div>
          <NavLink
            className="flex items-center gap-2"
            to={profile ? "/account" : "/login"}
            aria-label={profile ? "Account" : "Sign in"}
          >
            <UserRound size={20} />
            <span className="tool-name">{profile ? "Account" : "Sign in"}</span>
          </NavLink>
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        <Suspense
          fallback={
            <p role="status" className="my-24 text-center">
              Opening the journal…
            </p>
          }
        >
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/menu/:country?" element={<Book />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/my-menus" element={<Menus mode="mine" />} />
            <Route path="/explore" element={<Menus mode="public" />} />
            <Route path="/shared/:token" element={<Menus mode="shared" />} />
            {["account", "login", "register"].map((s) => (
              <Route key={s} path={"/" + s} element={<Auth />} />
            ))}
            <Route
              path="*"
              element={<Link to="/">Return to the journal</Link>}
            />
          </Routes>
        </Suspense>
      </main>
      {section !== "menu" && (
        <footer>
          <p className="footer-name">World Menu</p>
          <div className="footer-links">
            <Link to="/about">About the project</Link>
            <a href="https://github.com/pojw">
              Created by @pojw <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </div>
          <small>© {new Date().getFullYear()} World Menu</small>
        </footer>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  // Only the book opts into animated navigation, respecting reduced motion.
  <BrowserRouter useTransitions={false}>
    <QueryClientProvider client={client}>
      <StoreProvider>
        <App />
      </StoreProvider>
    </QueryClientProvider>
  </BrowserRouter>,
);
