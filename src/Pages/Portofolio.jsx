import { EXPERIENCE } from "../data/profile";
import Project from "../components/Project";

// The model that src/scene/stories.js builds for each project; a new project gets the
// slides until it is listed here.
const FORMS = {
  "agent-platform": "agents",
  nttea: "writer",
  rakuyaku: "checker",
  "qa-assist": "answers",
  linebot: "orders",
  aimedoc: "slides",
};

// All of them start folded except the first one, which shows what opening them does.
export default function Portofolio({ motion }) {
  return (
    <section id="work" className="section">
      <div className="wrap">
        <h2>Work</h2>
        {EXPERIENCE.flatMap(({ projects, ...job }, j) =>
          projects.map((project, i) => (
            <Project
              key={project.id}
              {...project}
              form={FORMS[project.id] ?? "slides"}
              job={i === 0 ? job : null}
              opened={i + j === 0}
              motion={motion}
            />
          )),
        )}
      </div>
    </section>
  );
}
