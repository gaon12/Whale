# Site logos

Whale uses the wiki's existing logo settings. No site profile is needed.
The navbar first uses an explicit `WhaleNavBarLogoImage` override, then
`Logos.wordmark.src`, `Logos.svg`, `Logos.1x`, or legacy `Logo`. With none configured,
it uses the bundled Whale image. A wordmark or SVG can avoid downloading a large
raster logo. The skin does not fetch remote images on the server or rewrite
original files. Use small variants in MediaWiki's standard logo settings when
available.

CSS contains the whole image from the first render. JavaScript does not crop
transparent padding or enlarge the image after decoding it. This keeps the logo
and nearby navigation at the same size before and after skin scripts load,
including on a slow connection. Transparent padding belongs to the source image.
Use a tightly cropped wordmark in the logo settings when a larger visible mark
is needed. The skin does not inspect image pixels in the browser.

The logo image box is 44 CSS pixels high on desktop and mobile. This gives
padded artwork more room than the previous 24px mobile height. The brand link
reserves 96px on mobile and 128px on desktop before the image downloads, so
loading the image cannot move nearby controls. Wide or tall artwork is contained
inside this box. These values do not change when site scripts adjust
the root text size. Browser page zoom still scales the whole page normally.
Mobile sizing also applies while the root still has `client-nojs`, before
MediaWiki startup changes it to `client-js`. Both startup states use the same
logo size, so a slow startup cannot switch from desktop sizing to mobile sizing.

After formatting and lint checks, run `composer test:renderers`, `composer analyse`,
`npm test`, and the `logo.spec.mjs`, `mobile-nav.spec.mjs`, and `chrome.spec.mjs`
browser tests. PHP checks cover wordmark, vector, raster, legacy, missing, and
explicit logo settings using unrelated example sites. Browser checks cover square,
wide, tall, and padded artwork at mobile and desktop widths, with and without
JavaScript. They also compare the image and link bounds before and after scripts
load to catch late size changes. A delayed image response also checks that
navigation stays in the same place while the logo downloads.
They also change the root text size and check that the logo dimensions stay fixed.
