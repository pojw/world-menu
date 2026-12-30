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
import { useEffect } from "react";
import { Globe2, ShoppingBag, UserRound, ArrowUpRight } from "lucide-react";
import { StoreProvider, useStore } from "./services/store";
import { Home, About } from "./Home";
import { Book } from "./features/book/Book";
import { Cart } from "./features/cart/Cart";
import { Menus } from "./features/menus/Menus";
import { Auth } from "./features/auth/Auth";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/fraunces/index.css";
import "@fontsource-variable/fraunces/wght-italic.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./styles.css";
const client = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: Infinity, refetchOnWindowFocus: false },
  },
});
function App() {
  const { items, profile } = useStore();
  const { pathname } = useLocation();
  useEffect(() => {
    if (!pathname.startsWith("/menu/")) window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <header>
        <Link to="/" className="brand">
          <Globe2 size={29} strokeWidth={1.5} />
          World Menu
        </Link>
        <nav>
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/menu">Menu</NavLink>
          <NavLink to="/explore">Explore</NavLink>
          <NavLink to="/my-menus">My menus</NavLink>
        </nav>
        <div className="tools">
          <NavLink
            className="flex items-center gap-2"
            to="/cart"
            aria-label="Cart"
          >
            <ShoppingBag size={20} />
            <span className="counter">
              {items.reduce((n, i) => n + i.quantity, 0)}
            </span>
          </NavLink>
          <NavLink
            className="flex items-center gap-2"
            to={profile ? "/account" : "/login"}
            aria-label={profile ? "Account" : "Sign in"}
          >
            <UserRound size={20} />
            <span className="hidden sm:inline">
              {profile ? "Account" : "Sign in"}
            </span>
          </NavLink>
        </div>
      </header>
      <main>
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
          <Route path="*" element={<Link to="/">Return to the journal</Link>} />
        </Routes>
      </main>
      <footer>
        <span className="label">World Menu · Vol. 01</span>
        <Link to="/about" className="inline-flex items-center gap-1">
          Behind the project <ArrowUpRight size={15} />
        </Link>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <QueryClientProvider client={client}>
      <StoreProvider>
        <App />
      </StoreProvider>
    </QueryClientProvider>
  </BrowserRouter>,
);
