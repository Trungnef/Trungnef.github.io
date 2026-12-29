import { EXPERIENCE } from "../data/profile";
import Streamed from "../components/Streamed";

// The shape that src/scene/forms.js builds beside each project; a new project gets
// the slides of "deck" until it is listed here.
const FORMS = {
  "agent-platform": "agents",
  nttea: "pages",
  rakuyaku: "pile",
  "qa-assist": "talk",
  linebot: "loop",
  aimedoc: "deck",
};

function Project({ id, title, brief, tools, job }) {
  return (
    <div className="scenic project">
      <div className="scenic__text">
        {job && (
          <header className="job">
            <h3>{job.company}</h3>
            <p>
              {job.role}, <span className="period">{job.period}</span>
            </p>
          </header>
        )}
        <h4>{title}</h4>
        <Streamed className="brief">{brief}</Streamed>
        {tools.length > 0 && (
          <ul className="tools" aria-label="Main tools">
            {tools.map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="room" data-form={FORMS[id] ?? "deck"} aria-hidden="true" />
    </div>
  );
}

export default function Portofolio() {
  return (
    <section id="work" className="section">
      <div className="wrap">
        <h2>Work</h2>
        {EXPERIENCE.map(({ projects, ...job }) =>
          projects.map((project, i) => <Project key={project.id} {...project} job={i === 0 ? job : null} />),
        )}
      </div>
    </section>
  );
}
