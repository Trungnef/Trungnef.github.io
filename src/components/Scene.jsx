import { useEffect, useRef, useState } from "react";

// Wheel scrolling that glides, for a mouse or trackpad.
async function startGliding() {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return null;
  const { default: Lenis } = await import("lenis");
  return new Lenis({
    autoRaf: true,
    anchors: true,
    lerp: 0.11,
    prevent: (node) => node.matches?.("textarea, .comments__list"),
  });
}

// Loads the 3D layer once the page is readable. With motion off it only draws
// still pictures; without WebGL the page closes the gaps left for it.
export default function Scene({ motion }) {
  const host = useRef(null);
  const [stage, setStage] = useState(null);

  useEffect(() => {
    let running = null;
    let gone = false;
    const { classList } = document.documentElement;
    const goFlat = (error) => {
      console.warn("The 3D layer does not run; the page works without it.", error ?? "No WebGL2.");
      if (gone) return;
      // The rooms close. Whoever has just followed a link to a section stays with it.
      const section = document.getElementById(window.location.hash.slice(1).toLowerCase());
      const there = section && Math.abs(section.getBoundingClientRect().top) < 100;
      classList.add("flat");
      if (there) section.scrollIntoView({ behavior: "instant" });
    };
    const start = async () => {
      try {
        const { createStage } = await import("../scene/stage");
        if (!gone) running = await createStage(host.current, goFlat);
        if (gone) running?.stop();
        else if (running) setStage(running);
        else goFlat();
      } catch (error) {
        goFlat(error);
      }
    };
    const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 150));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    const ticket = idle(start, { timeout: 800 });
    return () => {
      gone = true;
      cancel(ticket);
      running?.stop();
      setStage(null);
      classList.remove("flat");
    };
  }, []);

  useEffect(() => {
    stage?.setMotion(motion);
    // Gliding needs a graphics card that keeps up with it.
    if (!stage || stage.software || !motion) return undefined;
    let glide = null;
    let gone = false;
    startGliding().then((started) => {
      if (gone) started?.destroy();
      else glide = started;
    });
    return () => {
      gone = true;
      glide?.destroy();
    };
  }, [stage, motion]);

  return <div ref={host} className="scene" aria-hidden="true" />;
}
