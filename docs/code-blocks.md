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

## Validation

Run formatting and lint checks first:

```powershell
npm run format:check
npm run lint
```

Then run the checks and browser tests:

```powershell
npm test
$env:WHALE_BROWSER_CHANNEL = 'msedge'
npx playwright test tests/browser/code-blocks.spec.mjs
```

The browser tests load the skin's styles with SyntaxHighlight's wrapper layout.
They check both edges of ordinary and numbered code blocks, with and without
copy controls, at mobile and desktop widths in light and dark themes. They also
check that plain `pre` margins stay unchanged and that copying still uses only
the code text. The tests do not run the SyntaxHighlight parser itself.
