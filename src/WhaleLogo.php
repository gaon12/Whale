<?php

use MediaWiki\Config\Config;
use MediaWiki\MediaWikiServices;

/** Measure artwork before rendering, without fetching images over the network. */
class WhaleLogo {
	/** @return array<string,int|string>|null */
	public static function getData( string $url, Config $config ): ?array {
		$path = self::localPath( $url, $config );
		$bounds = null;
		if ( $path !== null && is_file( $path ) ) {
			$cache = MediaWikiServices::getInstance()->getMainWANObjectCache();
			$key = $cache->makeKey( 'whale', 'logo-bounds-v1', sha1( $path ), filemtime( $path ), filesize( $path ),
				function_exists( 'imagecreatefrompng' ) ? 'gd' : 'plain' );
			$bounds = $cache->getWithSetCallback( $key, 86400, static fn () => self::measure( $path ) );
		}
		if ( $bounds === null ) {
			$logos = $config->get( 'Logos' );
			$wordmark = is_array( $logos ) ? ( $logos['wordmark'] ?? null ) : null;
			if ( is_array( $wordmark ) && ( $wordmark['src'] ?? null ) === $url &&
				is_numeric( $wordmark['width'] ?? null ) && is_numeric( $wordmark['height'] ?? null ) &&
				(int)$wordmark['width'] > 0 && (int)$wordmark['height'] > 0 &&
				$wordmark['width'] <= 32768 && $wordmark['height'] <= 32768
			) {
				$width = (int)$wordmark['width'];
				$height = (int)$wordmark['height'];
				$bounds = [ 0, 0, $width, $height, $width, $height ];
			}
		}
		if ( $bounds === null ) {
			return null;
		}
		[ $x, $y, $width, $height, $sourceWidth, $sourceHeight ] = $bounds;
		return [
			'src' => $url,
			'view-box' => "$x $y $width $height",
			'width' => $width,
			'height' => $height,
			'source-width' => $sourceWidth,
			'source-height' => $sourceHeight,
		];
	}

	/** Resolve only files below the configured local wiki or upload directory. */
	private static function localPath( string $url, Config $config ): ?string {
		$server = $config->get( 'CanonicalServer' ) ?: $config->get( 'Server' );
		$server = is_string( $server ) ? rtrim( $server, '/' ) : '';
		$absoluteUrl = self::absoluteUrl( $url, $server );
		$roots = [
			[ $config->get( 'UploadPath' ), $config->get( 'UploadDirectory' ) ],
			[ $config->get( 'ScriptPath' ), $GLOBALS['IP'] ?? null ],
		];
		foreach ( $roots as [ $prefix, $directory ] ) {
			if ( !is_string( $prefix ) || !is_string( $directory ) || $directory === '' ) {
				continue;
			}
			$prefix = rtrim( self::absoluteUrl( $prefix, $server ), '/' ) . '/';
			if ( !str_starts_with( $absoluteUrl, $prefix ) ) {
				continue;
			}
			$relative = parse_url( substr( $absoluteUrl, strlen( $prefix ) ), PHP_URL_PATH );
			$root = realpath( $directory );
			if ( !is_string( $relative ) || str_contains( rawurldecode( $relative ), "\0" ) || $root === false ) {
				continue;
			}
			$path = realpath( $root . '/' . rawurldecode( $relative ) );
			if ( $path !== false && str_starts_with( $path, $root . DIRECTORY_SEPARATOR ) ) {
				return $path;
			}
		}
		return null;
	}

	private static function absoluteUrl( string $url, string $server ): string {
		if ( str_starts_with( $url, '//' ) ) {
			return ( parse_url( $server, PHP_URL_SCHEME ) ?: 'https' ) . ':' . $url;
		}
		return str_starts_with( $url, '/' ) ? $server . $url : $url;
	}

	/** @return array{int,int,int,int,int,int}|null */
	private static function measure( string $path ): ?array {
		// phpcs:ignore Generic.PHP.NoSilencedErrors.Discouraged -- Invalid images use the plain image fallback.
		$size = @getimagesize( $path );
		if ( $size === false || $size[0] < 1 || $size[1] < 1 ) {
			return null;
		}
		[ $width, $height, $type ] = $size;
		$whole = [ 0, 0, $width, $height, $width, $height ];
		// Keep decoding bounded. Other formats still get stable intrinsic dimensions.
		if ( $type !== IMAGETYPE_PNG || !function_exists( 'imagecreatefrompng' ) ||
			$width * $height > 16777216 || filesize( $path ) > 8388608
		) {
			return $whole;
		}
		// phpcs:ignore Generic.PHP.NoSilencedErrors.Discouraged -- A damaged PNG must not break the page.
		$image = @imagecreatefrompng( $path );
		if ( $image === false ) {
			return $whole;
		}
		imagepalettetotruecolor( $image );
		$left = $width;
		$top = $height;
		$right = -1;
		$bottom = -1;
		for ( $y = 0; $y < $height; $y++ ) {
			for ( $x = 0; $x < $width; $x++ ) {
				$color = imagecolorat( $image, $x, $y );
				if ( $color !== false && ( ( $color >> 24 ) & 127 ) < 127 ) {
					$left = min( $left, $x );
					$right = max( $right, $x );
					$top = min( $top, $y );
					$bottom = max( $bottom, $y );
				}
			}
		}
		return $right < $left ? $whole : [ $left, $top, $right - $left + 1, $bottom - $top + 1, $width, $height ];
	}
}
