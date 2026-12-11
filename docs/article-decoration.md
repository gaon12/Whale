# Article HTML decoration

Whale adds section buttons, heading numbers, copy links, folding controls, and
empty table cell classes after MediaWiki supplies article HTML. These controls
depend on reader preferences. They must not be stored in the shared parser output.

## Request boundaries

`WhaleHooks::isArticleView()` is shared by the HTML hook and the skin's article
module loader. It allows normal page views and old revision views. It skips
special pages, missing titles, edit and submit actions, history, visual editor
requests, and any request with a `diff` parameter. This includes `diff=0`, empty
diff parameters, and the default `action=view` used by comparison screens.

Skipped Whale views return before reading decoration preferences or parsing HTML.
They also skip the article and heading copy scripts. Reference previews and code
copy buttons still load for edit previews through their existing module rules.
Other skins keep the compatibility step that makes old cached folding blocks
readable.

## DOM work and parser formats

Plain HTML without headings, tables, folding blocks, or main-page theming returns
unchanged. Section mode does not force a DOM parse when no sections exist.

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

## Checks

Run PHP code style checks first, then `composer test:article-output`,
`composer test:renderers`, and `composer analyse`. The output test checks request
boundaries and verifies that skipped requests keep their HTML byte for byte.
Run `composer test:sections`, `composer test:folding`, `composer test:tables`, and
`composer test:mainpage` for shared DOM helper changes. Section tests cover both
parser formats, markup preservation, message lookup counts, and the no-op path.
The `article-decoration.spec.mjs` browser tests render actual PHP output from both
fixtures and exercise parent and child folding independently.
