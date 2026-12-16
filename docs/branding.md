# Site logos

Whale uses the wiki's existing logo settings. No site profile is needed.
The navbar first uses an explicit `WhaleNavBarLogoImage` override, then
`Logos.wordmark.src`, `Logos.svg`, `Logos.1x`, or legacy `Logo`. With none configured,
it uses the bundled Whale image. A wordmark or SVG can avoid downloading a large
raster logo. The skin does not fetch remote images on the server or rewrite
original files. Use small variants in MediaWiki's standard logo settings when
available.

Whale measures local raster images before it renders the navbar. For local PNG
images, PHP GD finds the visible artwork and removes only fully transparent outer
padding from the displayed view. This result is cached by file path, modification
time, and file size. The source image is never changed. Images above 16 megapixels
or 8 MiB keep their full bounds. If GD is unavailable, the full image is used.

The template includes the measured width, height, and viewBox. This reserves the
correct artwork ratio before the image downloads. JavaScript does not resize or
crop the logo, so loading skin scripts cannot enlarge it or move nearby controls.
No image is fetched over the network by PHP. Local paths must stay inside the
configured wiki or upload directory. For an external SVG wordmark, provide
`Logos.wordmark.width` and `Logos.wordmark.height` so its ratio is also known before
loading. An image without available dimensions uses the normal image fallback.

PC and mobile use the same rule: artwork fills the navbar height with 8 CSS pixels
of space above and below. Width follows the artwork ratio. There are no separate
96px or 128px brand boxes and no mobile-specific logo height. Very wide logos can
use up to 40% of the row, leaving room for account tools and the navigation menu.
If the larger artwork leaves too little space for all navigation icons, the menu
button appears during the first CSS layout.

After formatting and lint checks, run `composer test:logo`, `composer test:renderers`, `composer analyse`,
`npm test`, and the `logo.spec.mjs`, `mobile-nav.spec.mjs`, and `chrome.spec.mjs`
browser tests. PHP checks cover wordmark, vector, raster, legacy, missing, and
explicit logo settings using unrelated example sites. Browser checks cover square,
wide, tall, and padded artwork at mobile and desktop widths, with and without
JavaScript. They also compare the image and link bounds before and after scripts
load to catch late size changes. A delayed image response also checks that
navigation stays in the same place while the logo downloads.
They also check that changing text size keeps the logo within its navbar row.
Run `php -d extension=gd scripts/check-logo.php` on this Windows machine to check
transparent padding with its installed GD extension. The normal PHP checks also
cover the fallback when GD is disabled.
