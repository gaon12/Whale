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

All internal request values use URL-style strings, including `exchars='60'` and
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
also exclude div containers, so some page layouts have an empty lead summary.
Adjust the extension configuration for the wiki rather than adding skin-specific
filtering rules. See the [TextExtracts documentation](https://www.mediawiki.org/wiki/Extension:TextExtracts).

For a wiki whose lead text lives inside `div` containers, this is a starting
configuration for TextExtracts REL1_47. It keeps the default and local exclusions
except the broad `div` rule, and adds specific template and TOC classes:

```php
wfLoadExtension( 'TextExtracts' );
$wgExtensionFunctions[] = static function (): void {
    global $wgExtractsRemoveClasses;
    $wgExtractsRemoveClasses = array_values( array_unique( array_merge(
        array_diff( $wgExtractsRemoveClasses ?? [], [ 'div' ] ),
        [ '.toc', '.mw-editsection', '.infobox', '.navbox', '.metadata', '.reflist' ]
    ) ) );
};
```

MediaWiki merges extension arrays with their defaults after `LocalSettings.php`.
Assigning a list without `div` directly can therefore leave the default `div`
entry active. The callback runs after extension registration, removes that entry,
and keeps the other exclusions without duplicates. It runs once per request,
before any extract query. Keep unrelated navigation and notices inside
`noexcerpt` containers.
Check several pages before deploying: removing the generic `div` rule can expose
text from custom templates unless their classes are excluded. Keep a short,
visible introductory paragraph before the first heading on the main page.
`exintro` stops at that heading, so later paragraphs do not supply the lead.

Check the public API with `action=query`, `prop=extracts`, the page `titles`,
`exintro=1`, `explaintext=1`, and `exchars=60`. An empty `extract` explains an
absent description even when the extension is enabled. After changing exclusions,
purge the affected page and verify the API result and final HTML; check the
installed extension's cache behavior if the old result remains. Do not use the
whole page's stripped HTML as a fallback, because that can include CSS or menus.

Whale omits its description when TextExtracts is disabled or has no extract.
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
checks on the optional site profile. The metadata tests check the bridge; TextExtracts owns
the HTML filtering tests.
