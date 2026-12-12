# Code blocks

SyntaxHighlight owns the outside spacing of its code block. The `pre` element
inside `.mw-highlight` must have no margin. Keep the code's inside padding,
highlighted text, and copy controls.

## Empty gray strips

Whale gives ordinary `pre` elements a 16px top and bottom margin. SyntaxHighlight
puts its `pre` inside a wrapper with a background and `display: flow-root`.
That wrapper keeps the inner margins inside its background. If the ordinary
`pre` rule wins, the margins appear as empty gray strips above and below the
code.

The copy control styles already reset these margins after JavaScript adds
`.whale-code-block`. That did not cover the page before JavaScript ran or an
editor preview without copy controls.

`less/only-mw.less` resets the margin for `pre` elements inside `.mw-highlight`.
The rule works without JavaScript and is more specific than Whale's ordinary
`pre` rule. It does not change spacing around plain preformatted text or inline
code. The copy toolbar remains a separate control above the code.

## Line number gutters

SyntaxHighlight reserves a 3.5em start gutter for its 2.75em line number column.
Whale's general `pre` padding used to override that space, so the numbers could
cover the code. `less/only-mw.less` keeps the larger logical start padding on
numbered blocks. The rule is more specific than the ordinary and copy block
padding rules. It works before JavaScript loads and in editor previews.

The numbered `pre` is also positioned relatively. Line numbers then belong to
the code's scroll container and move with its text when scrolling horizontally.
This covers both direct number spans in article snippets and linked line numbers
in CSS, JavaScript, and other source pages. Line anchors and copy text are kept.
Logical padding supports both left-to-right and right-to-left code blocks.

## Copy controls in editor previews

The article viewer, full-page edit preview, and split editor preview use the
same copy toolbar. `SkinWhale.php` loads the separate `skins.whale.codeCopy`
module for `view`, `edit`, and `submit`. The view-only article module depends
on it, so the viewer still waits for copy controls before it reports ready.

`js/code-copy.js` prepares the initial code blocks and listens to the
`wikipage.content` hook. When WikiEditor replaces its preview after an edit,
the hook adds a copy toolbar to the new code blocks. Repeating the hook does
not add duplicate toolbars. A copy action reads the code from its own block,
so a preview can be copied without using stale code from the viewer or another
preview pane.
Source editor internals, such as CodeMirror lines and editable content, do not
receive copy controls. The toolbar belongs to rendered output, not source input.

## Language labels

The left side of the toolbar shows the language from SyntaxHighlight's
`mw-highlight-lang-*` class. The copy button stays on the right. Common names
use their usual spelling, such as JavaScript, Python, and C++. An unlisted
language keeps the name from its class. A plain `pre` without a language does
not get a made-up label.

Language labels use text content, not HTML. A long label is shortened with an
ellipsis so it cannot cover the copy button on a narrow screen. Labels and
button text are outside `pre`, so neither is included in the copied code.

## Validation

Run formatting and lint checks first:

```powershell
npm run format:check
npm run lint
php vendor/squizlabs/php_codesniffer/bin/phpcs -p -s
```

Then run the checks and browser tests:

```powershell
npm test
composer test
composer analyse
$env:WHALE_BROWSER_CHANNEL = 'msedge'
npx playwright test tests/browser/code-blocks.spec.mjs
```

The browser tests load the skin's styles with SyntaxHighlight's wrapper layout.
Numbered fixtures include its gutter, absolute number positions, and generated
number labels. They check separate number and code bounds before and after
horizontal scrolling in both directions, source line links, and clean copy text.
They check both edges of ordinary and numbered code blocks, with and without
copy controls, at mobile and desktop widths in light and dark themes. They also
check that plain `pre` margins stay unchanged and that copying still uses only
the code text. The tests do not run the SyntaxHighlight parser itself.
An editor fixture also checks matching viewer and preview controls, updated
preview text, and repeated content hooks. PHP tests check that edit and submit
actions load the copy module. The fixture does not run the WikiEditor extension.
The browser tests also check language labels, their position beside the copy
button, and the language change when a split preview is replaced.
