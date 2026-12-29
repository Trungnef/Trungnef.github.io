import { PUBLICATION, RESEARCH } from "../data/profile";
import Streamed from "../components/Streamed";

export default function Research() {
  return (
    <section id="research" className="section">
      <div className="wrap">
        <div className="scenic scenic--tall">
          <div className="scenic__text">
            <h2>Research</h2>
            <h3 className="paper">{PUBLICATION.title}</h3>
            <p className="note">
              First author, {PUBLICATION.venue}, {PUBLICATION.year}
            </p>
            <Streamed className="brief">{PUBLICATION.brief}</Streamed>
            <a className="button" href={PUBLICATION.url} target="_blank" rel="noopener noreferrer">
              Read it on arXiv
            </a>
          </div>
          <div className="room" data-form="steps" aria-hidden="true" />
        </div>
        <ul className="studies">
          {RESEARCH.map(({ title, organization, period }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p className="note">
                {organization}, <span className="period">{period}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
