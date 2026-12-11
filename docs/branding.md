# Site logos

Whale uses the wiki's existing logo settings. No site profile is needed.
The navbar first uses an explicit `WhaleNavBarLogoImage` override, then
`Logos.wordmark.src`, `Logos.svg`, `Logos.1x`, or legacy `Logo`. With none configured,
it uses the bundled Whale image. A wordmark or SVG can avoid downloading a large
raster logo. The skin does not fetch remote images on the server or rewrite
original files. Use small variants in MediaWiki's standard logo settings when
available.

Initial CSS sizing contains the whole image without assuming a site's aspect
ratio or transparent padding. This works before JavaScript loads and when remote
artwork cannot be inspected. Runtime transparency analysis can trim empty padding
from readable images. It samples at most 256 by 256 pixels.

After formatting and lint checks, run `composer test:renderers`, `composer analyse`,
`npm test`, and the `logo.spec.mjs`, `mobile-nav.spec.mjs`, and `chrome.spec.mjs`
browser tests. PHP checks cover wordmark, vector, raster, legacy, missing, and
explicit logo settings using unrelated example sites. Browser checks cover square,
wide, and tall artwork at mobile and desktop widths, with and without JavaScript.
