# Page delivery and site settings

Whale uses system fonts by default, prepares the compact mobile bar from the
early `client-js` class, and reserves recent-feed space. These changes are part
of the skin. See [Frontend dependencies](frontend-dependencies.md) for settings
and focused tests.

## Gaon Wiki logo and settings

The existing site logo is 4096 by 2089 pixels and 318,241 bytes. The supplied
`img/gaonwiki-logo-384.webp` preserves its aspect ratio and transparency at
384 by 196 pixels and 12,688 bytes. It is intended for the small navbar, not a
large sharing preview. The original site image remains unchanged. Its source is
<https://www.gaonwiki.com/w/logo.png>, SHA-256
`0d5a500e56460f35619abb585927aa276b6a228aa27e9ce37b70a688f8e7cab0`.
It was resized with sharp-cli, WebP quality 90:

```sh
npx --yes --package=sharp-cli sharp -i logo.png -o gaonwiki-logo-384.webp -f webp --quality 90 resize 384
```

The optional [Gaon Wiki settings](examples/gaonwiki-performance.php) select this
logo, enable the core canonical link, keep system fonts and stable feeds, adjust
TextExtracts exclusions, and hide detailed exceptions from public error pages.
They are specific to this site; the skin does not load them automatically.
Review existing local overrides first, then add this line last in
`LocalSettings.php`, after enabling TextExtracts:

```php
require_once __DIR__ . '/skins/Whale/docs/examples/gaonwiki-performance.php';
```

This repository does not contain the live `LocalSettings.php` or web server
configuration. Pushing the skin alone cannot select a replacement for a
site-configured logo or change those settings. After including the profile,
check the logo URL, the final canonical and description tags, and the TextExtracts
API result. Purge affected pages if extraction still uses old content.
The TextExtracts adjustment runs after extension registration because MediaWiki
would otherwise merge the default `div` exclusion back into the configured list.
Other default and site-specific exclusions are retained.
See [Page descriptions](page-description.md) for custom template exclusions and
the need for visible lead text before the first heading. Keep complete errors
available in protected server logs.

## Static file caching

Set caching on public static assets in the web server. For example, adapt this
Nginx location to the site's real script path and existing static-file locations:

```nginx
location ~* ^/w/(?:skins/Whale/(?:fonts|img)/.+\.(?:woff2|png|webp|svg)|logo\.png)$ {
    try_files $uri =404;
    expires 7d;
    access_log off;
}
```

This requires the correct existing document root. Run `nginx -t` before reloading.
Use a new filename or version when an asset changes. Do not apply this rule to
wiki HTML, API responses, private uploads, or authenticated pages. Keep
MediaWiki's cache rules for ResourceLoader responses; its unversioned startup
and site-style requests have different update requirements.

Cloudflare's deprecated-API warnings come from its injected challenge scripts.
Check updates and configuration with Cloudflare; the skin does not disable the
site's protection to raise an audit score. Unused CSS and JavaScript in a single
page audit can include menus, dialogs, editors, and extension code. Do not delete
them just because the initial main-page screen does not use them.

## Checking a release

Run format and lint checks before the related unit and browser tests. The logo
browser test verifies the asset's dimensions, byte budget, and mobile and desktop
navbar fit. PHP style checks include the optional settings example.

Measure the same public URL, device preset, and tool version before and after.
Record status codes, warnings, LCP, CLS, blocking time, bytes, and font requests.
Keep local Lighthouse results separate from PageSpeed's remote results and
28-day user experience data. Temporary reports belong outside the repository.
