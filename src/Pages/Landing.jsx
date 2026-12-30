import { useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { PROFILE } from "../data/profile";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import Scene from "../components/Scene";
import { useMotion } from "../useMotion";
import Home from "./Home";
import Portofolio from "./Portofolio";
import Research from "./Research";
import Skills from "./Skills";
import About from "./About";
import Contact from "./Contact";

export default function Landing() {
  const [motion, toggleMotion] = useMotion();

  // The browser looks for #section before React has drawn it, so go there again.
  // Links to the previous version of the site were capitalised, like #About.
  useEffect(() => {
    // A reloaded page, or one come back to, opens where the reader left it.
    if (performance.getEntriesByType("navigation")[0]?.type !== "navigate") return;
    const section = document.getElementById(window.location.hash.slice(1).toLowerCase());
    if (!section) return;
    const go = () => section.scrollIntoView({ behavior: "instant" });
    go();
    // Fonts that arrive later push the section down a little.
    const landed = window.scrollY;
    document.fonts.ready.then(() => {
      if (Math.abs(window.scrollY - landed) < 100) go();
    });
  }, []);

  return (
    <div className="site" data-motion={motion ? "on" : "off"}>
      {/* index.html says the same; this is for whoever comes here from the 404 page. */}
      <Helmet>
        <title>{`${PROFILE.name} | ${PROFILE.jobTitle}`}</title>
      </Helmet>
      <Navbar motion={motion} onToggleMotion={toggleMotion} />
      <Scene motion={motion} />
      <main>
        <Home />
        <Portofolio motion={motion} />
        <Research />
        <Skills motion={motion} />
        <About />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}
