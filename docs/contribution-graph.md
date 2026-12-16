# User contribution graph

Root user pages show a grid of daily edit counts when the graph is enabled.
The title is a plain `div`, so it does not become an article section or a
table of contents entry.

Hover over a day to see its date and edit count in a tooltip. The label uses
the existing `whale-contrib-graph-day` translation, including days with no
edits. Empty padding cells and legend colors do not show tooltips.

Keyboard users can Tab into the graph once, then use Up and Down to move by
one day or Left and Right to move by one week. Home and End move to the first
and last day. Focusing a day shows the same tooltip. Tab leaves the graph.
Touch users can tap a day. Escape, scrolling, resizing, or clicking outside
the graph closes the tooltip.

The tooltip sits outside the horizontal scroll area. It stays within the
viewport and uses the day cell as its anchor. The date label is plain text;
it is never inserted as HTML. The native title remains as a fallback when
JavaScript is unavailable.

The "Contributions" item in the page menu always opens the owner's edits. On a
subpage such as `User:Example/Notes`, it opens the edits of `Example`.
`composer test:renderers` checks this link.

Run formatting and lint checks first, then run the focused browser checks:

```powershell
npm run format:check
npm run lint
$env:WHALE_BROWSER_CHANNEL = 'msedge'
npm run test:browser -- tests/browser/contribution-graph.spec.mjs
```
