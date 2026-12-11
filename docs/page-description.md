# Page descriptions

Whale uses TextExtracts for the `description` meta tag. Enable the matching
MediaWiki release of the extension in `LocalSettings.php`:

```php
wfLoadExtension( 'TextExtracts' );
```

TextExtracts provides the lead summary. Whale requests `exintro`, `explaintext`,
`exchars=60`, and `exsectionformat=plain`, then normalizes whitespace and limits
the result to 60 Unicode characters. The extension may return slightly more than
the requested length. Whale does not parse wikitext or maintain its own HTML
extractor. The description is plain text, escaped by MediaWiki when it writes the
meta tag.

The query runs inside PHP with the current request context and reader permissions.
There is no HTTP request back to the wiki. TextExtracts manages its own extract
cache. Whale does not read private extension cache keys or add another cache.
The extension currently exposes extraction through its query module; the small
bridge uses that module's parameters instead of copying its private methods.

TextExtracts removes tables, styles, scripts, and reference markers through its
`ExtractsRemoveClasses` setting. Custom infoboxes or notes may require additional
selectors or the `noexcerpt` class. Citation removal and lead extraction depend
on the page HTML; they are not guaranteed for every template. Its default rules
also exclude div containers, so some page layouts have an empty lead summary.
Adjust the extension configuration for the wiki rather than adding skin-specific
filtering rules. See the [TextExtracts documentation](https://www.mediawiki.org/wiki/Extension:TextExtracts).

Whale omits its description when TextExtracts is disabled or has no extract.
It also skips missing and special pages, diffs, editor views, and old revision
requests, because the query returns the current page. If ArticleMetaDescription,
Description2, or WikiSEO is registered, that extension owns the description instead.
Legacy ArticleMetaDescription and Description2 class checks are also supported.
An existing description tag, including a differently cased name, is preserved.
These checks run before the extract query. Repeated initialization therefore
does not add another tag or run another query after a description is present.

Run PHP code style checks, then `composer test:page-description` and
`composer analyse`. Focused tests cover query parameters, request context,
Unicode length, empty and failed queries, skipped views, and each supported SEO
extension combination, existing descriptions, and repeated initialization.
The metadata tests check the bridge; TextExtracts owns
the HTML filtering tests.
