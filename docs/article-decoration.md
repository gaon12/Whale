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

## Checks

Run PHP code style checks first, then `composer test:article-output`,
`composer test:renderers`, and `composer analyse`. The output test checks request
boundaries and verifies that skipped requests keep their HTML byte for byte.
