<?php

use MediaWiki\Config\Config;
use MediaWiki\Output\OutputPage;
use MediaWiki\Registration\ExtensionRegistry;

/** Fill missing sharing metadata using data already loaded for the page. */
class WhaleSocialMetadata {
	public static function addToOutput( OutputPage $out, Config $config ): void {
		// WikiSEO manages a complete set, including tags emitted later in rendering.
		if ( ExtensionRegistry::getInstance()->isLoaded( 'WikiSEO' ) ) {
			return;
		}
		$title = $out->getTitle();
		$request = $out->getRequest();
		if ( !WhaleHooks::isArticleView( $title, $request ) || !$title?->exists() ||
			$request->getCheck( 'oldid' ) || !$out->isArticle()
		) {
			return;
		}
		$existing = [];
		foreach ( $out->getMetaTags() as [ $name, $value ] ) {
			$existing[strtolower( $name )] = $value;
		}
		$siteName = $config->get( 'Sitename' );
		$siteName = is_string( $siteName ) ? $siteName : '';
		$canonical = $out->getCanonicalUrl();
		// A redirect to a section adds "#section". The page address must not include it.
		$pageUrl = explode( '#', is_string( $canonical ) ? $canonical : $title->getCanonicalURL(), 2 )[0];
		$url = self::absoluteHttpUrl( $pageUrl );
		if ( $canonical === false && $url !== null &&
			$config->get( 'WhaleEnableCanonicalLink' ) !== false &&
			!$config->get( 'EnableCanonicalServerLink' ) && !self::hasCanonicalLink( $out )
		) {
			$out->setCanonicalUrl( $url );
		}
		$image = self::imageUrl( $config );
		$values = [
			'og:type' => 'website',
			'og:title' => $title->isMainPage() && $siteName !== '' ? $siteName : $title->getPrefixedText(),
			'og:site_name' => $siteName,
			'og:url' => $url ?? '',
			'og:description' => $existing['description'] ?? '',
			'og:image' => $image ?? '',
			'twitter:card' => 'summary',
			'twitter:description' => $existing['description'] ?? '',
		];
		$account = $config->get( 'XAccount' );
		if ( is_string( $account ) && preg_match( '/^@?[A-Za-z0-9_]+$/D', trim( $account ) ) ) {
			$account = '@' . ltrim( trim( $account ), '@' );
			$values['twitter:site'] = $account;
			$values['twitter:creator'] = $account;
		}
		foreach ( $values as $name => $value ) {
			if ( $value === '' || isset( $existing[$name] ) ||
				$out->hasHeadItem( 'meta:property:' . $name ) || $out->hasHeadItem( 'meta:name:' . $name )
			) {
				continue;
			}
			// MediaWiki escapes content and writes property= for Open Graph names.
			$out->addMeta( $name, $value );
		}
	}

	private static function hasCanonicalLink( OutputPage $out ): bool {
		foreach ( $out->getLinkTags() as $link ) {
			if ( isset( $link['rel'] ) && preg_match( '/\bcanonical\b/i', $link['rel'] ) ) {
				return true;
			}
		}
		foreach ( $out->getHeadItemsArray() as $html ) {
			if ( preg_match( '/<link\b[^>]*\brel\s*=\s*["\'][^"\']*\bcanonical\b/i', $html ) ) {
				return true;
			}
		}
		return false;
	}

	private static function imageUrl( Config $config ): ?string {
		$server = $config->get( 'CanonicalServer' );
		if ( !is_string( $server ) || $server === '' ) {
			$server = $config->get( 'Server' );
		}
		$server = is_string( $server ) ? self::absoluteHttpUrl( $server ) : null;
		// Server settings name an origin. A path or query must not change a root-relative logo.
		$origin = null;
		$parts = $server !== null ? parse_url( $server ) : false;
		if ( is_array( $parts ) && isset( $parts['scheme'] ) && isset( $parts['host'] ) ) {
			$origin = $parts['scheme'] . '://' . $parts['host'] .
				( isset( $parts['port'] ) ? ':' . $parts['port'] : '' );
		}
		foreach ( [ $config->get( 'WhaleOgLogo' ), $config->get( 'Logo' ) ] as $image ) {
			if ( !is_string( $image ) || $image === '' ) {
				continue;
			}
			if ( str_starts_with( $image, '//' ) ) {
				$scheme = $server !== null ? parse_url( $server, PHP_URL_SCHEME ) : 'https';
				$image = $scheme . ':' . $image;
			} elseif ( str_starts_with( $image, '/' ) && $origin !== null ) {
				$image = $origin . $image;
			}
			$url = self::absoluteHttpUrl( $image );
			if ( $url !== null ) {
				return $url;
			}
		}
		return null;
	}

	/** Never build public metadata from the incoming Host header or URL credentials. */
	private static function absoluteHttpUrl( string $url ): ?string {
		if ( preg_match( '/[\x00-\x20\x7F<>"\\\\]/', $url ) ) {
			return null;
		}
		$parts = parse_url( $url );
		if ( !is_array( $parts ) || !isset( $parts['scheme'] ) || !isset( $parts['host'] ) || $parts['host'] === '' ||
			!in_array( strtolower( $parts['scheme'] ), [ 'http', 'https' ], true ) ||
			isset( $parts['user'] ) || isset( $parts['pass'] )
		) {
			return null;
		}
		return $url;
	}
}
