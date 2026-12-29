# Page descriptions

Whale fills the `description` meta tag from the first prose paragraph of the
rendered article. `WhaleLeadParagraph` accepts a paragraph only when it sits
directly in an article section or its Whale folding body, was not produced by a template (Parsoid marks
those nodes with `about`), and has at least 20 characters. It drops references,
struck-out text, errors, styles, and links to missing templates, and skips raw
TeX. Text in tables, quotes, and navigation boxes is not used. This works for
articles that start with a heading or a navigation box, where the lead extract is
empty or holds only button labels. The HTML is already rendered for this reader,
so no query or extra permission check is needed.

When no such paragraph exists, Whale falls back to TextExtracts. Enable the matching
MediaWiki release of the extension in `LocalSettings.php`:

```php
wfLoadExtension( 'TextExtracts' );
```

TextExtracts provides the lead summary. Whale requests `exintro`, `explaintext`,
`exchars=120`, and `exsectionformat=plain`, then normalizes whitespace and limits
the result to 120 Unicode characters. Longer text ends at the last full sentence
when that leaves at least 50 characters. Otherwise it ends at a word with an
ellipsis. The extension may return slightly more than
the requested length. Whale does not parse wikitext. The description is plain text, escaped by MediaWiki when it writes the
meta tag.

The query runs inside PHP with the current request context and reader permissions.
There is no HTTP request back to the wiki. TextExtracts manages its own extract
cache. Whale does not read private extension cache keys or add another cache.
The extension currently exposes extraction through its query module; the small
bridge uses that module's parameters instead of copying its private methods.

All internal request values use URL-style strings, including `exchars='120'` and
boolean flags encoded as `'1'`. MediaWiki may run Unicode normalization before
casting a request value to a string. Passing an integer or boolean can therefore
raise a `TypeError` in the UTF normalizer. A stack trace may point at a library
bundled with TemplateStyles; the request value from the skin is the cause.

API setup, execution, and result-reading errors omit the optional description
and log a warning to the `Whale` channel. They do not prevent the article or an
error page from rendering. Check the server logs when descriptions are missing.

TextExtracts removes tables, styles, scripts, and reference markers through its
`ExtractsRemoveClasses` setting. Custom infoboxes or notes may require additional
selectors or the `noexcerpt` class. Citation removal and lead extraction depend
on the page HTML; they are not guaranteed for every template. Its default rules
also exclude div containers, which can remove Parsoid lead text completely.
Whale automatically removes only that broad `div` rule and adds `.toc`,
`.mw-editsection`, `.infobox`, `.navbox`, `.metadata`, and `.reflist` exclusions.
Other default and custom selectors are preserved. No site profile or extra
callback in `LocalSettings.php` is needed.

The skin registers a startup callback after MediaWiki has merged extension
defaults. It runs once per request before extraction. This updates the extension
configuration for all extract consumers, including its public API, so they share
the same filtering and cache. To keep full control of that setting, optionally set
`$wgWhaleConfigureTextExtracts = false`. This does not disable descriptions.
TextExtracts is still an optional extension and must be installed and enabled
separately; Whale does not enable extensions or fetch them automatically.
See the [TextExtracts documentation](https://www.mediawiki.org/wiki/Extension:TextExtracts).
Keep unrelated navigation and notices inside `noexcerpt` containers.
Check several pages before deploying: removing the generic `div` rule can expose
text from custom templates unless their classes are excluded. Keep a short,
visible introductory paragraph before the first heading on the main page.
`exintro` stops at that heading, so later paragraphs do not supply the lead.

Check the public API with `action=query`, `prop=extracts`, the page `titles`,
`exintro=1`, `explaintext=1`, and `exchars=120`. An empty `extract` explains an
absent description even when the extension is enabled. After changing exclusions,
purge the affected page and verify the API result and final HTML; check the
installed extension's cache behavior if the old result remains. Do not use the
whole page's stripped HTML as a fallback, because that can include CSS or menus.

Whale omits its description when there is no prose paragraph and TextExtracts is
disabled or has no extract.
It also skips missing and special pages, diffs, editor views, and old revision
requests, because the query returns the current page. If ArticleMetaDescription,
Description2, or WikiSEO is registered, that extension owns the description instead.
Legacy ArticleMetaDescription and Description2 class checks are also supported.
An existing description tag, including a differently cased name, is preserved.
These checks run before the extract query. Repeated initialization therefore
does not add another tag or run another query after a description is present.

An output object attempts extraction at most once, even when the result is empty
or a dependency fails. A weak-key map tracks attempts without retaining output
objects after their request ends. It stores no extract text and shares no content
between readers or output objects. Output not marked as article content skips
extraction. MediaWiki clears that flag when preparing its standard error pages,
so optional API work does not run on those pages.

Use `OutputPage::isArticle()` for this guard. MediaWiki REL1_47 has a
`setStatusCode()` method but no `getStatusCode()` method. Calling the missing
getter can fail both the original page and the error handler. The test stub must
not add that nonexistent getter, so static analysis catches a repeated mistake.

Run PHP code style checks, then `composer test:page-description` and
`composer analyse`. Focused tests cover query parameters, request context,
Unicode length, empty and failed queries, skipped views, and each supported SEO
extension combination, existing descriptions, and repeated initialization.
The request double enforces string normalization, and dependency failures include
`TypeError`, API usage errors, and initialization failures.
They also cover repeated empty or failed queries, non-article output, and release
of output objects used by the attempt guard.
Run `composer test:site-settings` for registration-order and custom-selector
checks on automatic extension setup. The metadata tests check the bridge; TextExtracts owns
the HTML filtering tests.
