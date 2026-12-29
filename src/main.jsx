import React from "react"
import { flushSync } from "react-dom"
import ReactDOM from "react-dom/client"
import "@fontsource-variable/mona-sans/wdth.css"
import "./index.css"
import "./styles/site.css"
import App from "./App.jsx"

// At once, not a moment later: a browser that reloads the page returns to the old
// place in it on the load event, and by then the page has to have its full length.
const root = ReactDOM.createRoot(document.getElementById("root"))
flushSync(() =>
	root.render(
		<React.StrictMode>
			<App />
		</React.StrictMode>,
	),
)

// Links glide through the page, but that return should not.
window.addEventListener("load", () => setTimeout(() => document.documentElement.classList.add("gliding"), 300))
