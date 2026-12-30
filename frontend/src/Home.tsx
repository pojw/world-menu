import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Compass } from "lucide-react";
import { useStore } from "./services/store";
export function Home() {
  const { countries } = useStore();
  return (
    <>
      <section className="hero">
        <div>
          <p className="label text-rust flex items-center gap-3">
            <Compass /> A culinary travel journal
          </p>
          <h1>
            A world of
            <br />
            <em>good food.</em>
          </h1>
          <p className="lead">
            Turn the pages of seven countries. Discover the stories behind their
            dishes and plan a meal in your own currency.
          </p>
          <div className="flex flex-wrap gap-5 items-center">
            <Link to="/menu" className="action">
              <BookOpen size={19} /> Open the menu
            </Link>
            <Link className="textlink" to="/about">
              About the project <ArrowRight size={15} />
            </Link>
          </div>
        </div>
        <Link to="/menu" className="cover">
          <img src="/cover.webp" alt="Open your culinary passport" />
        </Link>
      </section>
      <section className="index">
        <p className="label mb-5">Inside the journal</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {countries.map((c, i) => (
            <Link
              className="destination"
              key={c.code}
              to={"/menu/" + c.code.toLowerCase()}
            >
              <span className="label">
                0{i + 1} / {c.code}
              </span>
              <img src={"/images/" + c.dishes[0].id + ".webp"} alt="" />
              {c.name}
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
      <p className="label">Field notes / 01</p>
      <h1>Behind the project</h1>
      <p>
        World Menu explores a traveller’s question. What would the dishes I want
        to try cost in my home currency? The journal brings together regional
        food stories, estimated local prices and places to try them. Restaurant
        prices vary, and converted totals are planning estimates.
      </p>
      <h2>Designing the book</h2>
      <p>
        The learning goal was to trace a choice on a page through an entire
        application. React lets each leaf remember its expanded dish. TypeScript
        describes the data each component expects. Tailwind handles responsive
        spacing while custom CSS draws the spine and page turns.
      </p>
      <h2>Following a dish</h2>
      <p>
        A guest cart lives in the browser. Sign in and FastAPI merges it into
        the account cart. PostgreSQL keeps quantities linked to the right dish
        and prevents a retried merge from duplicating a meal. Supabase handles
        identity when configured.
      </p>
      <h2>Pricing a journey</h2>
      <p>
        Saved menus keep quantities, so reopening one gives a new estimate. The
        backend uses USD as a common base and checks Frankfurter reference rates
        on demand each week. This avoids running a dedicated scheduler.
      </p>
      <Link to="/menu" className="action">
        Open the menu <ArrowRight size={18} />
      </Link>
    </article>
  );
}
