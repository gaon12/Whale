# Article HTML decoration

Whale adds section buttons, heading numbers, copy links, folding controls, and
empty table cell classes after MediaWiki supplies article HTML. These controls
depend on reader preferences. They must not be stored in the shared parser output.

## Request boundaries

`WhaleHooks::isArticleView()` is shared by the HTML hook and the skin's article
module loader. It allows normal page views and old revision views. It skips
special pages, missing pages, edit and submit actions, history, visual editor
requests, and any request with a `diff` parameter. This includes `diff=0`, empty
diff parameters, and the default `action=view` used by comparison screens.
An old revision can still use section controls when the current page is missing.
The output must also be marked as article content. Core error screens that clear
that flag skip decoration and article scripts. Missing-page notices do not get
heading links, floating contents, or section navigation buttons.

Skipped Whale views return before reading decoration preferences or parsing HTML.
They also skip the article and heading copy scripts. Reference previews and code
copy buttons still load for edit previews through their existing module rules.
Other skins keep the compatibility step that makes old cached folding blocks
readable.

## Folding blocks without a title

A folding block without a title uses a default label. This label is saved in
HTML that all readers share, so it uses the wiki's language instead of the
current reader's language. `composer test:folding` checks this rule. Old pages
show the corrected label after MediaWiki parses them again.

## DOM work and parser formats

Plain HTML without headings, tables, folding blocks, or main-page theming returns
unchanged. Section mode does not force a DOM parse when no sections exist.

The folding preprocessor finds a collision-free literal marker in one forward
scan. Long runs of underscores in authored text must not trigger repeated scans
of growing prefixes. `composer test:folding` checks a 500,000-underscore fixture
against a one-second budget and preserves protected literal text.

For decorated fragments, Whale collects the heading list once before adding
section wrappers. Section controls, numbers, and copy links reuse that list.
Control labels are resolved once per fragment. Heading text is read without
cloning and deleting DOM nodes, and class checks use whole HTML class tokens.
The fragment is serialized once instead of once per top-level node.

Both legacy `mw-headline` headings and Parsoid headings are supported, including
`mw-heading` containers and nested `section[data-mw-section-id]` elements. Removing
the surrounding `#` collapse markers edits only text nodes. It preserves inline
links, formatting, fallback IDs, section IDs, and Parsoid metadata. Copy labels
exclude section controls, numbering, and edit links.

Parsoid heading text and inline formatting share a `mw-headline` span, matching
legacy output. Fallback IDs remain intact. The collapse button is inline in the
label; copy controls and edit links stay outside it.
Long titles wrap as one text area instead of shrinking each link or text fragment
as a separate flex item. Section numbers stay on one line. The decoration cache
version must change when this structure changes.
Section headings use the number, collapse button, and title in that order,
matching Parsoid output before `b2d5114`. That commit wrapped the label before
inserting the collapse button and moved it ahead of the number. Keep the number
and collapse button inline with the title so wrapping does not change this order.
Edit links stay at the right end or wrap below when space is limited.

Section numbers follow the same rules as MediaWiki's table of contents. When a
page skips a heading level, sibling sections still count up. For example, one
`h2` followed by two `h4` headings becomes `1.`, `1.1.`, and `1.2.`. The PHP
code and the JavaScript fallback use the same steps. `composer test:sections`
and `node scripts/check-floating-toc-behavior.mjs` check both.

Main-page portal detection also looks inside Parsoid's direct lead section
(`section[data-mw-section-id="0"]`). It keeps that wrapper, fallback IDs, and
page metadata. Recognized portal panels lose their old inline white backgrounds
and fixed text colors, so the same theme variables work in light, explicit dark,
and automatic dark mode. The recognized grid drops its old inline flex settings
so the skin's one-column and two-column breakpoints apply consistently.
Other authored layouts and warning colors are preserved.

## Checks

Run PHP code style checks first, then `composer test:article-output`,
`composer test:renderers`, and `composer analyse`. The output test checks request
boundaries and verifies that skipped requests keep their HTML byte for byte.
Run `composer test:sections`, `composer test:folding`, `composer test:tables`, and
`composer test:mainpage` for shared DOM helper changes. Section tests cover both
parser formats, markup preservation, message lookup counts, and the no-op path.
The `article-decoration.spec.mjs` browser tests render actual PHP output from both
fixtures and exercise parent and child folding independently.
Run `heading-wrapping.spec.mjs` for long Korean titles, inline links, deep section
numbers, narrow screens, and copy controls in both parser formats.

## Temporary tags from extensions

Some extensions put temporary tags such as `<mw:dt-replybuttonscontent>` in the
page and replace them with real controls later. DiscussionTools does this for
its reply buttons. MediaWiki runs Whale's hook before DiscussionTools, even when
DiscussionTools is loaded first in `LocalSettings.php`.

The PHP HTML parser drops the `mw:` part of these tag names. DiscussionTools then
cannot find its tags, and the reply buttons are missing. Whale hides the prefix
before parsing and restores it after serializing. `composer test:sections`
checks that these tags survive decoration.

DiscussionTools also puts an empty `span[data-mw-comment-start]` in each topic
heading. It reads the heading ID from the parent of this span. Whale keeps the
span directly inside the heading, before the `mw-headline` label. If the span
moves into the label, clicking a reply button shows a "comment not found" error.

`less/extensions/DiscussionTools.less` puts the topic details (latest comment,
comment count, and number of people) on a separate line in small text. MediaWiki
loads this file only on pages that use DiscussionTools.

## Reusing decorated HTML

The [`OutputPageBeforeHTML` result](https://www.mediawiki.org/wiki/Manual:Hooks/OutputPageBeforeHTML)
is outside MediaWiki's parser cache. A parser
cache hit alone does not avoid skin decoration. Whale therefore stores decorated
fragments in MediaWiki's main WAN object cache for one hour. A cache hit returns
the saved HTML without building or serializing a DOM. Both parser formats use
this path; no parser setting is required.

The wiki-local cache key contains a decoration version, a SHA-256 hash of the
complete input HTML, and a hash of the effective section and folding modes,
heading anchor setting, main-page flag and welcome text, interface language, and
resolved control labels. Changed parser output, reader options, site welcome
text, and message overrides select a new entry. The same resolved labels are
passed to the decorator, so the key always describes the displayed controls.
The shared parser output stays readable and does not receive reader preferences.

Plain fragments bypass the cache. Input or output larger than 512 KiB is not
stored, to stay below common backend item limits. Large articles still use the
optimized DOM path. Without a persistent main cache, repeated requests still
need DOM work. The cache does not remove work on misses or promise a production
CPU reduction without measurement.

Bump `ARTICLE_DECORATION_VERSION` in `src/WhaleHooks.php` whenever decoration behavior
changes. No parser purge is needed for this version change. Tests in
`composer test:article-output` check cache hits, content and option changes,
translated labels, main-page variants, and size limits with an in-memory cache.
