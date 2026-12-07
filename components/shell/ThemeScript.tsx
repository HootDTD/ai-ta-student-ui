const bootstrap = `(function(){var t;try{t=localStorage.getItem("theme")}catch{}document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))})();`;

/** Synchronous head script. Its source contains no request or user data. */
export function ThemeScript() {
  return <script id="hoot-theme" dangerouslySetInnerHTML={{ __html: bootstrap }} />;
}
