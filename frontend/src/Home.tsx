import { Link } from "react-router-dom";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { useStore } from "./services/store";
import "./home.css";

export function Home() {
  const { countries } = useStore();
  return (
    <>
      <section className="hero">
        <div className="introduction">
          <h1>
            A culinary
            <br />
            travel journal
          </h1>
          <p className="lead">
            Discover 56 dishes across seven countries. Build a menu and see what
            it costs in your own currency.
          </p>
          <div className="hero-actions">
            <Link to="/menu" className="action">
              <BookOpen size={22} /> Open the menu
            </Link>
            <Link className="textlink" to="/about">
              About the project <ArrowUpRight size={18} />
            </Link>
          </div>
        </div>
        <Link
          to="/menu"
          className="cover"
          tabIndex={-1}
          aria-label="Open the illustrated menu"
        >
          <img
            src="/journal.webp"
            srcSet="/journal-small.webp 768w, /journal.webp 1536w"
            sizes="(max-width:800px) min(95vw, 480px), min(49vw, 710px)"
            alt="An open sketchbook with ramen and tacos al pastor"
            width="1536"
            height="1024"
            fetchPriority="high"
          />
        </Link>
      </section>
      <section className="index" aria-labelledby="destinations">
        <h2 id="destinations">Browse by country</h2>
        <div className="destinations">
          {countries.map((country, i) => (
            <Link
              className="destination"
              key={country.code}
              to={"/menu/" + country.code.toLowerCase()}
            >
              <span
                className="stamp"
                aria-hidden="true"
                data-country={country.code}
              />
              <strong>{country.name}</strong>
              <span>
                Pages {2 * i + 1}–{2 * i + 2}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

export function About() {
  return (
    <article className="narrow">
      <span
        className="stamp float-right ml-4"
        aria-hidden="true"
        data-country="world"
      />
      <h1>About World Menu</h1>
      <p>
        How much would a bowl of ramen in Japan cost in your currency? The
        journal brings together regional food stories, estimated local prices
        and places to try them. Restaurant prices vary, and converted totals are
        planning estimates.
      </p>
      <h2>Designing the book</h2>
      <p>
        Each country has two pages of four dishes. Open a dish on the left and
        the right page stays put. React remembers each selection while React
        Router keeps the country and page in the URL. Tailwind handles layout
        and CSS draws the spine and turns the pages.
      </p>
      <h2>From page to cart</h2>
      <p>
        A guest cart lives in the browser. Sign in and FastAPI merges it into
        the account cart. PostgreSQL keeps quantities linked to the right dish
        and prevents a retried merge from duplicating a meal. Supabase handles
        identity when configured.
      </p>
      <h2>How estimates work</h2>
      <p>
        Saved menus keep quantities, so reopening one gives a new estimate. The
        backend uses USD as a common base and checks Frankfurter reference rates
        on demand each week. This avoids running a dedicated scheduler.
      </p>
      <Link to="/menu" className="action">
        <BookOpen size={21} /> Open the menu
      </Link>
    </article>
  );
}
