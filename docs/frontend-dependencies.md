# Frontend dependencies

Whale requires MediaWiki 1.47 or later and PHP 8.3 or later. Upgrade core
before installing this version of the skin. The skin requests the modern
`user-page`, `user-interface-preferences`, `notifications`, and `user-menu`
menus explicitly instead of the deprecated combined `personal` menu.
Revision dates come from `OutputPage::getMetadata()->getRevisionTimestamp()`
so the timestamp still belongs to the displayed revision, including old revisions.
Run `composer test` for the menu and timestamp regression checks, and
`npm run test:mediawiki` against the isolated 1.47 fixture to check rendering
with development warnings enabled.

Custom `{{{#!folding ... }}}` blocks support the default Parsoid parser and
the legacy parser. The legacy parser uses `ParserBeforeInternalParse`;
Parsoid uses the `WhaleFolding` DOM processor registered in `skin.json`.
Both share `WhaleFoldingParser` and leave shared cached output expanded.
Only Whale adds the interactive toggle and each user's collapsed state.
The Parsoid processor preserves parameter source metadata so HTML-to-wikitext
conversion keeps the authored folding syntax. It also reuses parsed extension
nodes to preserve Cite reference IDs regardless of extension load order.
Edit folding blocks in source mode; their parameter wrapper remains opaque
to visual editors.
No `$wgUseParsoidParser` override is required. Purge existing pages after
updating so cached output is regenerated with the new processor.

Whale's own JavaScript uses native DOM APIs. It does not call the jQuery API,
declare a jQuery module dependency, or ship Bootstrap. The dependency check in
`scripts/check-legacy-dependencies.mjs` applies to every skin source file,
including the table adapter.

This does not make a MediaWiki page independent of jQuery. In the supported
MediaWiki versions, core modules still use it. For example, `mediawiki.base`
depends on jQuery, `mw.Api` uses it internally, and the core table sorting and
collapsing modules are jQuery plugins. Extensions and site scripts can also
load their own dependencies. Whale must not remove the global library or
block these modules.

## Preserve native table behavior

MediaWiki's `mediawiki.page.ready` module initializes sortable tables from the
`wikipage.content` hook. It also initializes tables inserted by an editor
preview or another feature that fires that hook. When a table is sortable and
collapsible, core initializes sorting before collapsing.

Whale leaves sorting and its event handlers to core. Its table adapter uses a
`MutationObserver` to read the header classes and update the skin's sort
indicators and `aria-sort` attributes. It handles tables initialized before or
after the skin loads and observes each table only once. Nested tables keep
their own header state. Whale does not add another click handler, replace the
sorting algorithm, change sort keys, or move table rows itself.

Keep this boundary when changing tables. Replacing the core sorter would also
require matching number and date parsing, custom sort values, multiple sort
columns, row and column spans, and extension integrations. Removing jQuery
from the complete site requires a separate MediaWiki and extension migration.

## Recent feed space

`WhaleLiveRecentFixedHeight` now defaults to `true`. The server-rendered list
reserves room for the configured row count before JavaScript or the API starts.
The calculation includes the actual two-rem row height and list padding, so
skeleton rows and a full result fit in the same space. Short and empty results
keep that space. This prevents the next sidebar panel from moving down after
each result arrives. An error message can still expand the panel when it needs
space to explain a failed request.

Readers can turn off the fixed-height preference, and administrators can set
`$wgWhaleLiveRecentFixedHeight = false` for compact variable-height panels.
Stored `0` and `1` preference strings are read as booleans.
Run the PHP style check, `composer test:renderers`, `composer analyse`, format
and lint checks, `npm test`, and the `live-recent.spec.mjs` browser tests.

## Font delivery

System fonts are the default. The main style module contains no bundled font
declarations, so it does not download Pretendard or replace already painted text.
This removes the web font transfer and its layout shifts on a cold visit.

To keep the previous typography, opt in from `LocalSettings.php`:

```php
$wgWhaleUseWebFonts = true;
```

This loads `skins.whale.fonts`, with the existing self-hosted Pretendard subsets.
The module is added through the supported `Skin::getDefaultModules()` method;
the skin no longer calls its legacy `setupCss()` helper. Core keeps loading the
base styles declared in the skin options.
Only glyph ranges used by the page are downloaded. This choice adds transfer
and can move text when a fallback font is replaced. Existing font licenses and
files remain available. Site CSS can override `--whale-font-family` deliberately.
The password input retains its existing generic font.

Run format and lint checks, `npm test`, PHP style checks,
`composer test:renderers`, `composer analyse`, and
`npm run test:browser -- tests/browser/fonts.spec.mjs` after changing font delivery.
The tests check the loaded style modules, actual font requests, readable default
text, and the opt-in font files in the browser.

## Footer badges

Footer badges use their image width instead of the old 88px limit. Links do
not clip the image or force it into a 31px-high box with padding. Images keep
a maximum height of 31px and fit within the footer on narrow screens. Badge
links wrap onto another line when needed. This also applies to site badges
with the `whale-footer-brand-img` class.
Run `npm run test:browser -- tests/browser/footer.spec.mjs` to check 135px-wide
badges in light and dark mode at mobile and desktop widths.

## Mobile navigation icons

`$wgWhaleMobileAutoIcons` defaults to `true`. On screens below 1024px, Whale
shows navigation icons directly when all items fit beside the logo and account
tools. Navigation starts beside the logo with a small gap. Account tools stay
on the right. CSS gives navigation the width left by those controls. Container
queries compare that width with the number of 2rem minimum-width controls
during the first styled layout, before skin JavaScript loads. There is no startup switch
from the menu button to icons. CSS updates the mode after resizing or menu
changes. Icon controls prefer 2.75rem, then share the available row width down
to 2rem before switching to the menu button. Their height stays 2.5rem and the
icon artwork keeps its size. Menus with 32 or more items always use the button;
these cannot fit in the mobile header at the supported root text size. Browsers without container
queries keep the menu button. If there is not enough room, or an item has no
icon, it uses the menu button. Labels remain available to screen readers. Dropdowns still open on click.
Set `$wgWhaleMobileAutoIcons = false;` in `LocalSettings.php` to always use the
menu button on these screens. A native details control opens the overflow menu
even before JavaScript loads or when it is disabled. The first layout also works
while MediaWiki still has the `client-nojs` class, including when an optimizer
delays its head scripts.
The overflow button sits at the right edge of the navigation space, just before
account tools. This also applies when automatic icons are disabled. Its panel
fills the navbar width with a 0.5rem inset on each side. Long menus scroll
within the space below the complete header, including its search row.
On desktop, a third-level menu arrow stays at the right end of its full-width
parent item. Only top-level navbar arrows use a fixed gap after their label.
Run `navbar-submenus.spec.mjs` to check short and long parent labels and keyboard
access to the third-level links.
On mobile, inline icon items do not position their dropdown panels. The navbar
is the containing block, so second-level panels use its full width instead of
the 32–44px icon width. Third-level menus fill the available space inside that
panel. The same submenu tests check both inline icons and the overflow menu
at 320px, 390px, and 768px.
Run the mobile navigation browser tests to check fitting, overflow, dropdowns,
the disabled setting, and the first layout with delayed skin scripts. The wide
logo cases at 320px, 360px, and 375px also check that compact controls use the
remaining space without overlapping account tools.
The icon check uses separate `:has()` conditions because Wikimedia LESS does not
parse a comma-separated relative selector list here, even though Node LESS does.
Query widths are calculated in a LESS variable before the container query, so
both compilers emit a CSS length instead of an unevaluated multiplication.
Before deployment, compile the styles with Wikimedia LESS as well as Node LESS.
With `WHALE_MEDIAWIKI_BASE_URL` pointing to the MediaWiki script directory, run
`npm run test:browser -- tests/browser/resource-loader-styles.spec.mjs` to check
the real ResourceLoader response. HTTP 200 alone does not prove compilation
worked: ResourceLoader can put a LESS exception inside a CSS comment.

## Notification and profile spacing

Below 1024px, one bell links to `Special:Notifications` when Echo reports unread
alerts or notices. Its badge shows the combined count, capped at `99+`.
Desktop keeps the separate Echo controls and their popups.

The notification group reserves `0.75rem` after its last control, before the
profile button. The mobile layout keeps this space instead of resetting all
notification margins to zero. Count badges can extend beyond their icon without
touching the profile button. The automatic mobile menu includes this margin
when deciding whether the navigation icons fit.
Run the mobile navigation browser tests to check a `99+` count badge from
320px to 1440px, with automatic icons enabled and disabled. These tests also
check that the profile menu still opens and returns keyboard focus on Escape.

## Mobile search focus

The mobile header keeps the navigation controls in the first row and always shows
search directly below them. There is no search open or close button. The input
keeps its native form, search actions, autocomplete hook, access key, and `/`
keyboard shortcut. Focusing search leaves navigation and account tools visible.

The early `client-js` styles reserve both rows before skin scripts load. The
resize observer updates the article clearance when the header changes size.
The `client-nojs` layout keeps search and navigation links visible too.
The mobile tests cover both layouts, delayed scripts, resizing, and submission.

The navbar search input uses `1rem` (16px at Whale's root size) below 1024px,
including the search row shown before JavaScript loads. This avoids the small
input text that can trigger focus zoom in iOS Safari. The desktop input keeps its
compact size. User pinch zoom remains available; the viewport meta tag does not
disable zoom or set a restrictive maximum scale.

Run `npm run test:browser -- tests/browser/mobile-nav.spec.mjs` to check focus,
computed input size, and page and form boundaries before and after typing.
These checks cover narrow anonymous and signed-in layouts. Chromium emulation
does not reproduce the iPhone keyboard or prove behavior on every Safari version;
check a physical device after deployment.

## Section heading dividers and edit links

Article headings from `h1` through `h6` have a thin bottom divider and space
above it. This also applies to older markup without a `.mw-heading` wrapper
and to headings with section folding controls. The divider uses the theme's
heading border color in light and dark mode.

MediaWiki places section edit links beside the heading inside `.mw-heading`.
Whale uses this wrapper as a single row and lets the title shrink and wrap
inside it. The inner heading does not add another full-width row, margin,
or divider. Edit and source-edit links keep their existing URLs and remain
keyboard accessible, including when section folding is disabled.
Run `npm run test:browser -- tests/browser/section-edit-links.spec.mjs` to
check short and long headings from 320px to 1440px.
Run `npm run test:browser -- tests/browser/heading-dividers.spec.mjs` to
check all six heading levels with and without wrappers and folding controls
in light and dark mode at desktop and mobile widths. Each heading row must
have exactly one divider, spanning the row's full width.

## Login dialog layout

The login fields and submit button are `3rem` high. The links below the form
share a row when they fit and can wrap without overlapping.
Run `npm run test:browser -- tests/browser/login-modal.spec.mjs` to measure
the rendered controls from 320px to 1440px in light and dark mode. This test
replaces text searches in the LESS files, which could match an unrelated rule.

The dialog sends the "remember me" field only when the reader selects the box.
MediaWiki treats every sent checkbox value as selected, even `0`. Run
`node scripts/check-login-behavior.mjs` to check both choices.

## Image placeholders

Images get a placeholder only while they are loading. An image that already
loaded or failed does not get one, because the browser will not report its
result again. Run `npm run test:browser -- tests/browser/images.spec.mjs`.

## Share button

After copying a page address, the share button shows a short message and then
its normal label. Only the text changes, so the icon always stays visible.
Run `npm run test:browser -- tests/browser/share-button.spec.mjs` to check it.

## Short URL dialog layout

The short URL field and copy button share one border. They sit side by side
from 1024px and stack at smaller widths.
Run `npm run test:browser -- tests/browser/short-url-modal.spec.mjs` to measure
both layouts at 320px, 768px, and 1440px.

## Section collapse controls

Click a section title or its arrow button to open or close the section. The
button also works with the keyboard. The arrow changes direction to show the
current state, and a collapsed title keeps `1.25rem` of space below it. Section
numbers use the same link color when open and closed, so they stay easy to read.

Links also work when their target is inside a closed section or folding block.
Whale first opens every closed part around the target and then scrolls to it.
This covers contents links, normal page links, footnote links, and addresses
that end with a section name.
Run `npm run test:browser -- tests/browser/section-toggle.spec.mjs` to check
the controls at 390px and 1440px. The test uses the real PHP section markup.

## Article contents box

The contents box is at least `12rem` wide and grows to fit its section names.
Long names wrap inside the article. The arrow hides or shows the list. Borders
and links use the light or dark theme colors.
Run `npm run test:browser -- tests/browser/article-toc.spec.mjs` to check these
rules. The floating contents list has separate tests in `toc.spec.mjs`.

The floating list is rebuilt only when article content changes or the page
crosses the `1024px` desktop width. Other size changes only update positions,
so an open mobile list stays open when the browser's address bar moves.
A heading inside closed content uses the position of the part that opens it.

## Desktop navbar layout

From 1024px, the navbar shows the logo, menu, search, notifications, and login
controls in that order. The bar uses the site's main color without a border or
gradient. Menu links are `2.5rem` high.
Run `npm run test:browser -- tests/browser/navbar.spec.mjs` to measure the order,
spacing, colors, and control sizes. Logo scaling and mobile icons have their own
tests in `logo.spec.mjs` and `mobile-nav.spec.mjs`.

## Reading progress bar

The `4px` reading progress bar stays at the bottom of the screen. It grows
from the left in left-to-right pages and from the right in right-to-left pages.
It does not block clicks and is hidden when the page is printed.
Run `npm run test:browser -- tests/browser/reading-progress.spec.mjs` to check
scrolling, both text directions, clicks, and print output. `npm test` checks the
phone safe-area rules in the LESS source because the browser test has no notch.

## Validation

```bash
npm run format:check
npm run lint
npm test
npm run test:browser -- tests/browser/table-sorting-state.spec.mjs tests/browser/tables.spec.mjs tests/browser/table-overflow.spec.mjs
```

The isolated table tests run without a jQuery global or a module loader. They
check delayed core initialization, sort state changes, repeated content hooks,
and dynamic preview content. MediaWiki 1.47 integration tests verify
real ascending and descending sorting together with table folding. The core
API, login, theme settings, and preview hooks keep their existing contracts.

Core references: [page initialization](https://github.com/wikimedia/mediawiki/blob/REL1_47/resources/src/mediawiki.page.ready/ready.js)
and [module dependencies](https://github.com/wikimedia/mediawiki/blob/REL1_47/resources/Resources.php).

For deprecated module dependencies, non-Git extension installations, and
Cloudflare beacon errors, see [MediaWiki 1.47 script warnings](mediawiki-147-troubleshooting.md).

## Recent changes

The filters, open menu and abbreviation key share Whale's dark colors.
The menu can appear outside the form. Keep its styles scoped to the menu
so other dialogs keep their own colors. Run
`npm run test:browser -- tests/browser/recent-changes.spec.mjs` to check
manual dark mode and both system color settings.

## Loading the API

The common module loads `mediawiki.api` only when a feature calls
`whale.getApi()`. Concurrent calls share one API client. The article scripts
leave cookie and URL helpers to the modules that use them. Run
`node scripts/check-runtime-contracts.mjs` to check loading and reuse.
