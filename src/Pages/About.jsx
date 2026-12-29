import { CERTIFICATIONS, EDUCATION, HONORS, PROFILE } from "../data/profile";

const Awards = ({ items }) => (
  <dl className="awards">
    {items.map(({ title, period }) => (
      <div key={title}>
        <dt>{title}</dt>
        <dd>{period}</dd>
      </div>
    ))}
  </dl>
);

export default function About() {
  return (
    <section id="about" className="section">
      <div className="wrap scenic scenic--tall">
        <div className="scenic__text">
          <h2>About</h2>
          <h3>{EDUCATION.degree}</h3>
          <p className="note">
            {EDUCATION.institution}
            <br />
            <span className="period">{EDUCATION.period}</span>, GPA {EDUCATION.gpa}
          </p>
          <Awards items={[...CERTIFICATIONS, ...HONORS.filter(({ first }) => first)]} />
          <details className="more">
            <summary>More awards</summary>
            <Awards items={HONORS.filter(({ first }) => !first)} />
          </details>
        </div>
        <div className="room room--portrait" data-form="corridor">
          <img
            src={PROFILE.photo}
            alt={`${PROFILE.name} beside an ornate metal gate at night`}
            width="960"
            height="1200"
            loading="lazy"
          />
        </div>
      </div>
    </section>
  );
}
