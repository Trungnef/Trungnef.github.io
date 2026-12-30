# trungnef.github.io

Personal website and CV of **Bui The Trung**, AI Engineer: https://trungnef.github.io/

## Updating the content

Everything the website and the CV say lives in [`src/data/profile.js`](src/data/profile.js). The
website shows the short texts (`intro`, `brief`, `steps`, `tools`); the CV has the full ones.

1. Edit `src/data/profile.js`.
2. Run `npm run cv` (needs Chrome or Edge). It rebuilds `public/CV_Master.pdf` and cuts the CV's
   text into the tokens that the 3D layer shows (`src/scene/tokens.json`, `src/data/cv.json`).
3. If the name, role, employer or `intro` changed, change `index.html` too: search engines and
   link previews read the title and description from that file.

Every project can be folded up and opened. Opened, its 3D model acts out the `steps` listed beside
it. A new project gets the slides until it has a model of its own: add one to
`src/scene/stories.js`, with a part for each step, and name it in `src/Pages/Portofolio.jsx`.

## Running it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # writes dist/
npm run preview  # serves dist/
```

Comments and the admin pages (`/login`, `/dashboard`) need Supabase. Copy `.env.example` to `.env`
and fill it in; without it those parts stay off.

## Publishing

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes `dist/`.
Comments and the admin pages work there only if the repository has the secrets `VITE_SUPABASE_URL`
and `VITE_SUPABASE_ANON_KEY` (Settings → Secrets and variables → Actions).

In the repository's settings, **Pages → Source must be "GitHub Actions"**. With "Deploy from a
branch", GitHub also publishes the unbuilt source, and when that finishes last the site is blank.

## How the page is built

React and Vite. The 3D layer is plain WebGL2, without a library.

- `src/Pages`, `src/components`: the content, in HTML. An element with `data-form="…"` is a room for
  the 3D form of that name.
- `src/scene/stage.js` runs the 3D layer: it sends the tiles to the room nearest to where people
  read, and reacts to scrolling, pointing and dragging. `stories.js` has the models of the projects
  and `forms.js` the forms of the other sections: they say where every tile goes. `tiles.js` draws
  the tiles and their shadows, and `light.js` the lines of light and the glow.
- Every tile is one token of the CV, cut with the tokenizer of GPT-4o.
- The button at the end of the menu pauses all motion. Visitors whose system asks for reduced motion
  start with it paused, and without WebGL the page is just its text.
- On computers without a graphics card the browser draws the tiles with the processor. The layer then
  draws 30 frames a second at a lower resolution, without shadows and glow. There, and on phones, it
  comes to rest after a minute without input.
