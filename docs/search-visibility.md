# Search and answer visibility

Whale's description can influence a search result snippet. Google may use the
page body instead, and chooses the snippet length for the query and device.
The 60-character description is a skin choice, not a universal SEO requirement.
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

Site checks still need the deployed wiki: inspect the final head for canonical,
robots, description, and any structured data; check public page status codes,
robots.txt, sitemap coverage, and Search Console indexing; measure server cache
hits and response time. Repository tests cannot establish production indexing,
AI citations, crawler access, or the final output of installed extensions.

Run format and lint checks, `npm test`, and
`npm run test:browser -- tests/browser/search-snippets.spec.mjs` after changing
snippet boundaries. The browser test checks that article text remains eligible
and that a marked login dialog still opens and closes at desktop and mobile sizes.
