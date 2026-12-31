# Search and answer visibility

Whale's description can influence a search result snippet. Google may use the
page body instead, and chooses the snippet length for the query and device.
The 120-character description is a skin choice, not a universal SEO requirement.
See [Google's snippet guidance](https://developers.google.com/search/docs/appearance/snippet)
and [TextExtracts setup](page-description.md).

The templates mark navigation, site notices, recent-change sidebars, action
menus, and dialog copies with `data-nosnippet`. This asks supporting search
engines to leave common interface text out of snippets. The article, its main
heading, and its original references remain outside these regions. The attribute
does not hide content from readers, restrict crawling, or protect private data.
It also does not guarantee that every AI crawler will follow this hint.

SEO, GEO, and AEO share a need for accessible, accurate content, clear titles and
headings, descriptive links, sources, and useful answers. Google states that its
SEO practices also apply to generative AI search. A skin cannot guarantee ranking
or inclusion in AI answers. See [Google's AI search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide).

MediaWiki owns the page title, canonical URL, robots directives, language links,
access checks, and parser output. Keep these core signals intact. Configure any
structured data through an SEO extension using real page facts. Whale leaves
descriptions to WikiSEO, ArticleMetaDescription, or Description2 when registered.
Do not add duplicate canonicals or invented FAQ, author, review, or rating data.

On current article views, Whale fills a missing canonical URL using the title's
canonical URL from MediaWiki. No host name or site-specific include is needed.
Core canonical generation, an existing link, and WikiSEO keep priority. Set
`$wgWhaleEnableCanonicalLink = false` only to opt out of this skin fallback.

The talk button uses `rel="nofollow"` while the talk page does not exist, so
crawlers spend fewer requests on 404 responses. Readers can still open the link.

## Article landmarks and links

The page has one native `main` landmark containing its title and article. Site
notices, sidebar feeds, and the site footer remain outside it. Article and notice
links have no underlines, including hover and focus states. Keyboard focus keeps
a visible outline. Internal links keep their normal colors, including red links
for missing pages. External links in the article and site notice use green
colors for light and dark mode, including links inside `plainlinks` containers.
These scoped rules override a common site-level
`.external` color marked `!important`, which otherwise can make links unreadable.
The `plainlinks` class still hides the external-link icon.

Run format and lint checks, `npm test`, and the `accessibility.spec.mjs` browser
tests after changing these rules. Tests simulate a later low-contrast site rule,
check light and dark contrast, link colors, and the absence of underlines in
normal, hover, and focus states. They also check the landmark boundary. They do
not replace a full accessibility review.

## Sharing metadata

`WhaleSocialMetadata` fills missing Open Graph title, type, site name, URL, image,
and description tags on existing current article views. It reuses the description
already on `OutputPage` for `og:description` and `twitter:description`. It does not
make another extract query, parse HTML, or read the article body. If no description
exists, it leaves both summaries absent. The default type is `website`; an SEO
extension can supply a more specific type using real page facts.

Existing meta tags are preserved without regard to name casing. OpenGraphMeta's
`meta:property:*` head items are also preserved. WikiSEO owns all sharing metadata
when registered, including tags emitted later in rendering. Other extensions
should use `addMeta()` or the `meta:property:*` / `meta:name:*` head item keys to
allow duplicate detection. Check the final head when installing a new provider.

The fallback image uses `WhaleOgLogo`, then `Logo`. Root-relative images resolve
against the configured `CanonicalServer` origin, falling back to `Server` when
that setting is absent. Protocol-relative images use the configured scheme.
Only absolute HTTP and HTTPS URLs without credentials, raw spaces, control
characters, quotes, angle brackets, or backslashes are emitted. The incoming Host
header is not used to build images. MediaWiki escapes each meta value when writing
HTML. This validation does not download images or replace access controls.

Whale adds `twitter:card=summary` and valid configured `XAccount` handles only
when absent. It skips diffs, editors, history, old revisions, special and missing
pages, and output not marked as article content, including core error pages.
The guard uses the supported `OutputPage::isArticle()` API, not an HTTP status
getter. It does not set robots directives or add JSON-LD.
The old site-name/title `keywords` tag was removed: Google does not use that meta
tag for indexing or ranking. See [Google's supported tags](https://developers.google.com/search/docs/crawling-indexing/special-tags)
and the [Open Graph protocol](https://ogp.me/). Sharing previews are useful, but
these tags do not guarantee better search rankings or AI citations.

Run PHP code style checks, `composer test:social-metadata`,
`composer test:page-description`, `composer test:renderers`, and `composer analyse`
after changing this bridge. Tests cover existing providers, repeated calls,
skipped views, Unicode text, configured URLs, malformed images, and credentials.

## Site configuration

Whale uses MediaWiki's configured public URL for its canonical fallback. No
site-specific domain or extra settings file is needed. `og:url` helps sharing
previews but does not replace `<link rel="canonical">`. When a redirect points to a
section, `og:url` leaves out the `#section` part. Inspect the final head
to confirm there is exactly one canonical link on a normal article. Sites that
already enable the [core canonical setting](https://www.mediawiki.org/wiki/Manual:$wgEnableCanonicalServerLink)
keep core handling of page URLs, actions, and language variants.

Keep the existing `noindex`, `nosnippet`, and preview limits when they express the
site's policy. Do not add a broad `index,follow` tag or force larger image previews
from the skin. Audit `robots.txt`, sitemap URLs, HTTP status codes, and crawler
access in production. OpenAI separates OAI-SearchBot for search from GPTBot for
model training; choose these policies explicitly in server configuration. See
[OpenAI's crawler documentation](https://developers.openai.com/api/docs/bots).
There is no special GEO or AEO meta tag required by these sources.

Site checks still need the deployed wiki: inspect the final head for canonical,
robots, description, and any structured data; check public page status codes,
robots.txt, sitemap coverage, and Search Console indexing; measure server cache
hits and response time. Repository tests cannot establish production indexing,
AI citations, crawler access, or the final output of installed extensions.

Run format and lint checks, `npm test`, and
`npm run test:browser -- tests/browser/search-snippets.spec.mjs` after changing
snippet boundaries. The browser test checks that article text remains eligible
and that a marked login dialog still opens and closes at desktop and mobile sizes.
