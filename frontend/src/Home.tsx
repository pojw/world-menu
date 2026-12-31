import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import "./home.css";

function OpenMenu() {
  return (
    <Link to="/menu" className="open-menu">
      Open the menu <ArrowRight size={20} aria-hidden="true" />
    </Link>
  );
}

export function Home() {
  return (
    <section className="hero">
      <Link
        to="/menu"
        className="cover"
        tabIndex={-1}
        aria-label="Open the illustrated menu"
      >
        <img
          src="/journal.webp"
          srcSet="/journal-small.webp 768w, /journal.webp 1536w"
          sizes="min(94vw, 64svh, 630px)"
          alt="An open sketchbook with ramen and tacos al pastor"
          width="1536"
          height="1024"
          fetchPriority="high"
        />
      </Link>
      <h1>What does a local meal cost?</h1>
      <p className="lead">
        Discover the stories behind 56 regional dishes, from Mexican tacos to
        Japanese ramen. Build a menu and see its estimated cost in your
        currency.
      </p>
      <OpenMenu />
    </section>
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
        A guest cart lives in the browser. Sign in to combine it with your saved
        dishes. Edits appear immediately. Choose Save cart on the cart page to
        keep your selection for your next visit.
      </p>
      <h2>How estimates work</h2>
      <p>
        Saved menus keep quantities, so reopening one gives a new estimate. The
        backend uses USD as a common base and checks Frankfurter reference rates
        on demand each week. This avoids running a dedicated scheduler.
      </p>
      <OpenMenu />
    </article>
  );
}
