import { useEffect, useState } from "react";
import { SKILLS } from "../data/profile";

const TURN = 2600; // milliseconds each group stays lit

export default function Skills({ motion }) {
  const [lit, setLit] = useState(0);
  const [held, setHeld] = useState(false);

  // The groups light up in turn until the reader points at one.
  useEffect(() => {
    if (!motion || held) return undefined;
    const timer = setInterval(() => setLit((group) => (group + 1) % SKILLS.length), TURN);
    return () => clearInterval(timer);
  }, [motion, held]);

  return (
    <section id="skills" className="section">
      <div className="wrap scenic scenic--tall scenic--turned">
        <div className="scenic__text">
          <h2>Skills</h2>
          <dl className="skills" onPointerLeave={() => setHeld(false)}>
            {SKILLS.map(({ title, items }, i) => (
              <div
                key={title}
                data-lit={lit === i || undefined}
                onPointerEnter={() => {
                  setHeld(true);
                  setLit(i);
                }}
              >
                <dt>{title}</dt>
                <dd>{items.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="room" data-form="clusters" data-lit={lit} aria-hidden="true" />
      </div>
    </section>
  );
}
