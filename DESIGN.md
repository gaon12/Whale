# Whale design guide

Whale is an open, document-focused wiki skin. The article and sidebar share a
white page. A solid blue navigation bar, clear text, and visible 1px borders give
the page structure. Avoid raised controls and rounded card frames.

## Shared visual rules

| Role | Light default | Use |
| --- | --- | --- |
| Page and article | `#FFFFFF` | One continuous reading surface |
| Main action | `#1778C8` | Navigation and the primary edit action |
| Text | `#202D3A` | Headings and body text |
| Secondary text | `#667785` | Dates, field hints, and utility labels |
| Border | `#CBD5DF` | Article frames and section separators |
| Muted surface | `#F6F8FA` | Toolbars and hover context |

Site and user palettes still override the theme colors. Use Pretendard for
both content and controls. Article text is 16px with a line height of 1.7;
most navigation and utility text is 14–15px. Document surfaces have square
corners. Interactive controls use a 2px corner radius and no decorative shadow.
Reserve a small shadow for menus that overlap other content. Keyboard focus
indicators remain visible.

The design references are a full article screen and a separate login state.
Keep the real logo, authored content, translated labels, and existing actions
instead of copying sample text or extra navigation invented by a mockup.

## Page layout

- Use a simple navigation bar that is 52px tall. Keep the Gaon Wiki logo and
  the existing blue theme.
- Keep mobile navigation on one line. A button opens the navigation menu.
  Search replaces the same line with the search field. Keep the search query
  and the standard search form. `/` opens search, and Esc closes it. Put the
  logout link in the account menu.
- On desktop, place a square, bordered article beside a 320px sidebar, with a
  16px gap. Use a 280px sidebar at viewport widths from 1024px to 1199px.
  The navigation bar and page share a container with 16px of padding on each
  side and a maximum width of 1400px. Use a maximum width of 1280px at viewport
  widths from 1200px to 1399px. At 1440px, the article area is 1032px wide.
- Put site notices below the navigation bar and outside the white article
  area. On desktop, notices span both columns. The article and sidebar start
  at the same height below the notice.
- Arrange the article header and content in this order: title, last edit
  time, page tools, categories, and article text. Keep the title and text in
  the same article area.
- Show a redirect source on its own line below the page tools and above the
  categories. Use an icon, a light background, and an even border. Render
  this line on the server. Keep its original links and translated text.
  Leave parent page links and revision details in the normal subtitle.
- Put categories before the article text. Use an even 1px border and align
  links vertically. On narrow screens, let the category list wrap naturally.
- The reading default is 16px text with a line height of 1.7. Keep
  long table content inside the article area, and keep table labels wide
  enough to avoid wrapping one character per line.
- At widths of 1024px and above, show footnotes in a small popup near their
  number. On smaller screens, use a centered dialog. Show `[number] text`
  on a white surface with square corners and a thin border. Do not use a
  shadow or a speech-bubble arrow. Put a full-width gray close button
  below the text on mobile. Do not add a visible title or a decorative icon.
  Support links inside notes, repeated notes, and keyboard controls.
  Footnotes must also work in full-page and split editor previews. Read the
  note from the same preview pane as the clicked number. Opening a note must
  keep the editing position. Only an explicit click on the number inside the
  popup should scroll to the note. See [Footnote previews](docs/reference-previews.md).
- On the homepage, keep the author's two-column layout below a short welcome
  message. Separate sections with thin borders. Stack the columns only at
  widths of 640px and below. Keep the authored column structure, layout
  styles, content, and links.

## Identity and scope

The login dialog is one white surface, 420px wide on desktop, with square
corners, 32px inner spacing, and no shadow. Do not add a colored header, a
round lock badge, or leading field icons. Fields and the primary button are
48px high. Keep the password visibility control and the existing form labels,
links, validation, and keyboard behavior. Use a light 18% backdrop. On phones,
the dialog sits at the bottom, uses 20px side padding, and scrolls internally
when the visible height is short.

Use the logo and theme colors to express the site's identity. The top
navigation bar uses a solid primary color.
Do not add large hero sections, other decorative gradients, decorative cards,
large shadows, or colored strips along the left edge of standard controls.

Use an even 1px border around the article and each sidebar feed. A horizontal
rule separates the article header from its body. Keep feed heading separators
visible and use the shared border color in both themes. Homepage columns keep
their authored order, with a square outer border and separators between their
sections. Keep these areas free of shadows. The edit action uses a solid theme
color, while secondary actions stay quiet.
Show errors and warnings through clear text and an even border color.

Keep the desktop section markers beside the scrollbar, as requested by the
user. Each marker follows the actual position of its section in the document.
Do not replace them with a list below the sidebar. Mobile section navigation
must include every section and support keyboard controls. Measure the actual
fixed header height so it does not cover article content.

## Long equations

When SimpleMathJax renders a formula, keep it at its original size. A long
formula can be wider than the space left after a list indent or beside the
sidebar. Let readers scroll just that formula sideways. Short formulas should
stay on the same baseline as the surrounding text. MathJax can leave extra
space below its symbols. Keep that space from adding a vertical scrollbar.

Run `npm run test:browser -- tests/browser/math-overflow.spec.mjs` to check
the layout. The test adds the rendered equations after the article loads.
It checks that readers can reach the last symbol without moving the page.

## Validation

Check article and homepage layouts at widths of 320, 390, 768, 1024, and 1440px.
Check light and dark themes, long section lists, wrapped categories, infoboxes,
and overlap between fixed navigation and page tools. When comparing screens,
separate differences caused by content length from differences caused by the
skin layout.

`tests/browser/login-modal.spec.mjs` checks the rendered login form at four
widths in light and dark themes. It covers password visibility, the remember
checkbox, a failed login response, focus return, and a short mobile viewport.
It uses a local API stub. Real authentication and ResourceLoader integration
are checked by `tests/browser/mediawiki.spec.mjs` when an isolated MediaWiki
installation is configured.

Code blocks must not show empty strips caused by margins inside a highlighted
code wrapper. Keep spacing outside SyntaxHighlight's wrapper and padding inside
the code. See [Code blocks](docs/code-blocks.md) for the layout rule and checks.
Use the same code copy toolbar in the article viewer and editor previews,
including split previews that update while the user types.
Show the SyntaxHighlight language on the left of the toolbar and the copy
button on the right. Keep both outside the copied code text.
