<?php

/** Optional site settings. Include last in Gaon Wiki's LocalSettings.php. */
$wgWhaleUseWebFonts = false;
$wgWhaleLiveRecentFixedHeight = true;
$wgWhaleNavBarLogoImage = $wgScriptPath . '/skins/Whale/img/gaonwiki-logo-384.webp?ce6661a7925b';
$wgCanonicalServer = 'https://www.gaonwiki.com';
$wgEnableCanonicalServerLink = true;

// Enable TextExtracts separately with wfLoadExtension( 'TextExtracts' ).
// Extension registration merges arrays with defaults. Remove div after that merge.
$wgExtensionFunctions[] = static function (): void {
	global $wgExtractsRemoveClasses;
	$wgExtractsRemoveClasses = array_values( array_unique( array_merge(
		array_diff( $wgExtractsRemoveClasses ?? [], [ 'div' ] ),
		[ '.toc', '.mw-editsection', '.infobox', '.navbox', '.metadata', '.reflist' ]
	) ) );
};

// Keep detailed exceptions in server logs instead of the public error page.
$wgShowExceptionDetails = false;
$wgLogExceptionBacktrace = true;
