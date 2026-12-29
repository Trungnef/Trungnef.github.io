import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { PROFILE } from "../data/profile";

export default function NotFound() {
  return (
    <main className="site lost">
      <Helmet>
        <title>{`Page not found | ${PROFILE.name}`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <h1>404</h1>
      <p className="lead">There is no page at this address.</p>
      <Link className="button" to="/">
        Go to the front page
      </Link>
    </main>
  );
}
