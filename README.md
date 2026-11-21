# personal-website

Personal portfolio site for Brendan Reyes. Plain HTML, CSS, and JavaScript, no build step.

- `index.html`, `styles.css`, `main.js`: the portfolio (Frutiger Aero theme: glass panels, poppable bubbles, a sky that follows the visitor's local time)
- `fun.html`, `fun.css`, `fun.js`: the Bubble Room, a page about my interests with bubble physics, a "Just bubbles" mode, a screensaver mode, and a rare aurora bubble with a full-screen pop effect
- `404.html`: the page Vercel shows for missing URLs
- `favicon.svg`, `favicon.png`, `apple-touch-icon.png`: tab and home-screen icons
- `images/`: headshot, project images, and `og.jpg` (the preview image for shared links)
- `vercel.json`: tells Vercel to serve the files as-is

If the site moves to a custom domain, update the `og:url` and `og:image` addresses in `index.html` and `fun.html`.
