import { PROFILE } from "../data/profile";
import { tokenCount } from "../data/cv.json";

export default function Home() {
  return (
    <section id="top" className="hero">
      <div className="room" data-form="stream" aria-hidden="true" />
      <div className="wrap hero__text">
        <h1>{PROFILE.name}</h1>
        <p className="lead">
          <strong>
            {PROFILE.jobTitle} at {PROFILE.employer}.
          </strong>{" "}
          {PROFILE.intro.replace(" ", "\u00a0") /* no lonely "I" at the end of a line */}
        </p>
        <div className="actions">
          <a className="button" href={PROFILE.cvPath} download={PROFILE.cvFileName}>
            Download CV
          </a>
          <a className="button button--quiet" href="#work">
            See my work
          </a>
        </div>
      </div>
      <p className="hero__note">
        The ribbon is my CV as GPT-4o reads it: {tokenCount.toLocaleString("en-US")} tokens.
      </p>
    </section>
  );
}
