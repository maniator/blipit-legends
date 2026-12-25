# Search engines and shared links

What search engines, AI assistants and link previews see of `blipit.net`, and where each part is set.

| Part                                       | Where                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Home page: title, description, share image | `src/index.html`                                                                            |
| Facts about the game and studio (JSON-LD)  | `src/index.html`                                                                            |
| Text for readers that run no scripts       | the `<noscript>` in `src/index.html`                                                        |
| Help pages: title and description          | the top of each file in `help-site/src/content/docs/`                                       |
| Help pages: share image, name of the site  | `help-site/astro.config.mjs`                                                                |
| Help pages: breadcrumbs (JSON-LD)          | `help-site/src/components/Head.astro`                                                       |
| Lists of pages                             | `public/sitemap.xml` (the game) and `/help/sitemap-index.xml` (the help, made by the build) |
| `robots.txt`                               | `public/robots.txt`                                                                         |
| Titles of the app's other pages            | `src/shared/utils/pageTitles.ts`                                                            |

- **Only the home page and the help are meant to be found.** Most of the app's other pages (`/teams`, `/saves`, a league) show what is stored on the visitor's own device, and the rest, such as `/contact` and `/credits`, are not worth searching for. They all serve `src/index.html`, whose canonical address is the home page, which asks search engines to count them as that page. They are not in a sitemap. Don't block them in `robots.txt`: a blocked page can't pass that request on.
- **A page that should be found needs its own HTML**, with its text in it, like the help. A route of the app won't do.
- **Descriptions** stay under about 155 characters, say what is on the page and are not repeated on another page.
- **The short name is "BlipIt Legends"**, never just "BlipIt". `alternateName` in the structured data says so, because search engines can show it as the name of the site.
- **A changed claim** in the home page's description also goes in its Open Graph, Twitter, JSON-LD and `<noscript>` copies. `src/test/seo.test.ts` fails when they differ.
- **Preview deployments** are kept out of search by Vercel, which adds `X-Robots-Tag: noindex` to them.
- **A missing `.xml`, `.txt`, `.json` or `.ico` file** answers 404 instead of the game (`vercel.json`), so a robot never reads the game's page as a site map. The service worker leaves those addresses alone too (`src/shared/utils/notPages.ts`).
- **The home screen keeps one short line** under the logo. The longer text belongs in the description, the structured data, the `<noscript>` and the help. The `<noscript>` says only what the description and the help say. Never hide other text for robots.
- **An address that doesn't exist** still answers with the game, which goes to the home page or says that the help page isn't there. Search engines see the home page as its main address, so this does little harm.

## Measuring it

- **Google Search Console** and Bing Webmaster Tools show which searches lead here, how often, and which pages are listed. Nothing in the page is needed for that.
- **PostHog** has three charts on the BlipIt dashboard: visits from search engines and AI assistants, the first page of those visits, and how many started a game. It gets the name of the site, never the words searched for: [analytics.md](analytics.md). Every page load is a visit of its own, so someone who lands on a help page and then opens the game is not in the third chart. Some assistants don't say where a visitor came from, so all three count too few.
