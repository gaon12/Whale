# Whale design guide

Whale is a flat, document-focused wiki skin. A white article area and sidebar
sit on a light gray background. Reading and a clear order of information come
before decoration.

## Page layout

- Use a simple navigation bar that is 52px tall. Keep the Gaon Wiki logo and
  the existing blue theme.
- Keep mobile navigation on one line. A button opens the navigation menu.
  Search replaces the same line with the search field. Keep the search query
  and the standard search form. `/` opens search, and Esc closes it. Put the
  logout link in the account menu.
- On desktop, place one white article area beside a 320px sidebar, with a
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
- The reading design target is 16px text with a line height of 1.7. The current
  default in `less/whale/base.less` is 15px with a line height of 1.5. Keep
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

Use the logo and theme colors to express the site's identity. Only the top
navigation bar uses a gradient from the primary color to the secondary color.
Do not add large hero sections, other decorative gradients, decorative cards,
large shadows, or colored strips along the left edge of standard controls.

The existing article and sidebar cards use a 12px corner radius. Buttons and
search fields use a 10px corner radius. Show errors and warnings through clear
text and an even border color.

Keep the desktop section markers beside the scrollbar, as requested by the
user. Each marker follows the actual position of its section in the document.
Do not replace them with a list below the sidebar. Mobile section navigation
must include every section and support keyboard controls. Measure the actual
fixed header height so it does not cover article content.

## Validation

Check article and homepage layouts at widths of 320, 390, 768, 1024, and 1440px.
Check light and dark themes, long section lists, wrapped categories, infoboxes,
and overlap between fixed navigation and page tools. When comparing screens,
separate differences caused by content length from differences caused by the
skin layout.

Code blocks must not show empty strips caused by margins inside a highlighted
code wrapper. Keep spacing outside SyntaxHighlight's wrapper and padding inside
the code. See [Code blocks](docs/code-blocks.md) for the layout rule and checks.
Use the same code copy toolbar in the article viewer and editor previews,
including split previews that update while the user types.
Show the SyntaxHighlight language on the left of the toolbar and the copy
button on the right. Keep both outside the copied code text.
