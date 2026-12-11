<?php

/** Optional site settings. Include last in Gaon Wiki's LocalSettings.php. */
$wgWhaleUseWebFonts = false;
$wgWhaleLiveRecentFixedHeight = true;
$wgWhaleNavBarLogoImage = $wgScriptPath . '/skins/Whale/img/gaonwiki-logo-384.webp';
$wgCanonicalServer = 'https://www.gaonwiki.com';
$wgEnableCanonicalServerLink = true;

// Enable TextExtracts separately with wfLoadExtension( 'TextExtracts' ).
// Keep useful lead text in div containers and exclude specific interface boxes.
$wgExtractsRemoveClasses = [
	'table', 'figure', 'script', 'input', 'style', 'ul.gallery',
	'mw\\:editsection', 'editsection', 'meta', 'sup.reference', 'ol.references',
	'.error', '.nomobile', '.noprint', '.noexcerpt', '.sortkey',
	'.toc', '.mw-editsection', '.infobox', '.navbox', '.metadata', '.reflist',
];

// Keep detailed exceptions in server logs instead of the public error page.
$wgShowExceptionDetails = false;
$wgLogExceptionBacktrace = true;
