import { PROFILE } from "../data/profile";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer__row">
        <p>
          © {new Date().getFullYear()} {PROFILE.name}
        </p>
        <p>
          <a href={`${PROFILE.github}/Trungnef.github.io`} target="_blank" rel="noopener noreferrer">
            Source of this page
          </a>
        </p>
      </div>
    </footer>
  );
}
