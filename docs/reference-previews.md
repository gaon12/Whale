# Footnote previews

Whale shows the text of a footnote when a reader clicks its number. On desktop,
hovering over the number or focusing it with the keyboard also opens the popup.
At viewport widths below 1024px, a click opens a dialog whose center is one
third of the viewport height from the top. It fades in briefly at its final
position without sliding down. The same position is used when it closes.

## Appearance

Use a plain surface with square corners and a thin border. Show the note as
`[number] text`. Do not add a shadow, a speech-bubble arrow, a visible heading,
or a decorative icon. On mobile, keep the full-width close button below the
note. Keep the theme colors, readable links, and keyboard focus indicators.

The popup is a short reading aid. Its border separates the note from the
article without making it look like a raised card.

Long mobile notes scroll inside the dialog. Its maximum height leaves space
above and below the upper-third position and keeps the close button visible,
including on short landscape screens. Reduced-motion settings still apply.

## Editor support

The same behavior works in the full-page edit preview and the preview pane
beside WikiEditor's text editor. It also works after the preview replaces its
content while the user types.

Opening a footnote keeps the page and preview pane at their current positions.
The number inside the popup is a separate link to the full footnote. Clicking
that link scrolls the split preview pane, without moving the editor or the page.
On a normal article or full-page preview, it scrolls the page to the note.

Scrolling the page or preview pane closes a desktop popup. Scrolling a long
note inside the popup keeps it open. Esc closes the popup and returns keyboard
focus to the original footnote link. On mobile, the close button and backdrop
also return focus to the original link.

## How the code works

- `src/SkinWhale.php` loads `skins.whale.references` for the `view`, `edit`, and
  `submit` actions. Page history does not load the footnote script.
- `skin.json` defines the footnote module separately from view-only article
  tools. The article module depends on it, so article tools are ready only
  after the footnote module is ready.
- `js/reference-modal.js` listens for events on the document. New preview
  content therefore works without adding a new handler to each footnote.
- The full-page and split previews can contain identical footnote IDs. The
  script searches the clicked preview for its note instead of searching the
  whole document.
- Preview links can use the article URL while the editor URL includes
  `action=edit` or `action=submit`. The script ignores editor-only options and
  accepts the current article's URL when resolving a preview link. Links to
  another page or website keep their normal browser behavior.
- If the script cannot find a valid note, the link keeps its normal anchor
  behavior. Modified clicks, such as Ctrl-click, also keep browser behavior.

Before this fix, the footnote script was part of the view-only article module.
Edit pages did not load it, so clicking a preview footnote only jumped to its
anchor. A document-wide lookup could also select a note from the wrong preview.

## Validation

Run formatting and lint checks before tests:

```powershell
npm run format:check
npm run lint
php vendor/squizlabs/php_codesniffer/bin/phpcs -p -s
```

Then run the checks and tests:

```powershell
npm test
composer test
composer analyse
$env:WHALE_BROWSER_CHANNEL = 'msedge'
npx playwright test tests/browser/references.spec.mjs
```

The browser tests cover light and dark themes, desktop and mobile layouts,
keyboard controls, long notes, repeated notes, fallback links, and preview
updates. Editor cases include duplicate note IDs, full-page and split previews,
article URLs in preview links, and scrolling only the split preview pane.
The PHP tests check which actions load the footnote module.

The editor browser cases use a local fixture with WikiEditor's preview class
names. They do not run the WikiEditor extension or its parsing API. Check the
actual editor on an isolated MediaWiki installation before deployment.
