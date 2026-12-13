# Missing pages

A normal missing article uses a compact, left-aligned notice inside the existing
document frame. The requested page name remains the page's only heading.
The notice uses paragraphs for its title and help text, followed by links to
create the page, search for its title, and open the main page. It has no large
404 badge, icon card, or duplicate edit toolbar. The sidebar and desktop or
mobile recent-change feeds follow the same settings as existing pages.

The search action explicitly opens the content profile (`profile=default`) with
`fulltext=1`, so it searches instead of trying to open the missing title. Navbar
searches also select the content profile when a title has no matching page.
Readers can still choose the advanced profile on the search results page.
The navbar search button submits `search`, `title`, `profile=default`, and
`fulltext=1` in that order. The full-text autocomplete link uses the same fields.
The search button's translated label is only display text, not the `fulltext`
value. The separate view button keeps MediaWiki's direct page lookup.

The notice is a named region. Its title is a paragraph, not an article section.
It must not get a section number, collapse button, heading link, floating
contents entry, or section navigation button. The layout follows the configured
Whale colors and light, dark, or automatic theme. Long page names and actions
wrap on small screens. The notice needs no extra settings or webfonts.

`SkinWhale::isMissingPageView()` limits the notice to missing, ordinary page
views whose output is still article content. Existing pages, system messages,
special pages, editing, history, diffs, old revisions, and non-article error
output retain core content. Create and search links use MediaWiki's URL builders.
MediaWiki keeps control of permissions and the response status. No GET request
creates a page, and the skin does not change a 404 response to a successful one.

While a missing-page notice is open, Whale checks its title once a minute using
the same notice as revision updates. When the page exists, the notice says that
it has been created and offers **View page**. It never reloads automatically.
Hidden tabs, editing, network failures, and dismissal follow the revision notice
rules. System messages and error screens do not start creation checks.
Run `revision-notice.spec.mjs` and `revision-notice-mediawiki.spec.mjs` to check
creation detection, navigation, and inline saves along with revision updates.

Run format and lint checks before tests. For PHP changes, run PHP code style
checks, `composer test:renderers`, `composer test:article-output`, and
`composer analyse`. Run `npm test` and the `missing-pages.spec.mjs` and
`article-decoration.spec.mjs` browser tests with `WHALE_BROWSER_CHANNEL=msedge`
on Windows. The focused checks cover request boundaries, no article controls,
escaped notice text, long titles, theme colors, and working action links.

With an isolated MediaWiki installation, also run
`missing-pages-mediawiki.spec.mjs` to check real 404 responses and default system
messages, content search links, and navbar search fallback on desktop and mobile.
This check does not create pages. The separate revision notice integration check
creates and removes its own isolated test pages.
