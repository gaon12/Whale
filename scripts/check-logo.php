<?php

/** Check local logo dimensions, transparent padding, and local file boundaries. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
require_once __DIR__ . '/../src/WhaleLogo.php';

$directory = sys_get_temp_dir() . '/whale-logo-' . bin2hex( random_bytes( 6 ) );
mkdir( $directory );
$GLOBALS['IP'] = $directory;
$config = new class( $directory ) extends Config {
	public array $settings;

	public function __construct( string $directory ) {
		$this->settings = [
			'Server' => 'https://wiki.example',
			'CanonicalServer' => 'https://wiki.example',
			'ScriptPath' => '/wiki',
			'UploadPath' => '/images',
			'UploadDirectory' => $directory,
		];
	}

	public function get( string $name ): mixed {
		return $this->settings[$name] ?? null;
	}
};
$files = [];
try {
	$config->settings['Logos'] = [ 'wordmark' => [
		'src' => 'https://cdn.example/wordmark.svg', 'width' => 200, 'height' => 50,
	] ];
	$data = WhaleLogo::getData( 'https://cdn.example/wordmark.svg', $config );
	if ( $data === null || $data['view-box'] !== '0 0 200 50' ) {
		throw new RuntimeException( 'Reserve the configured external wordmark ratio without downloading it.' );
	}
	if ( WhaleLogo::getData( 'https://other.example/wordmark.svg', $config ) !== null ) {
		throw new RuntimeException( 'Do not fetch or guess dimensions for an external image.' );
	}

	$path = $directory . '/logo.png';
	$files[] = $path;
	copy( __DIR__ . '/../img/logo.png', $path );
	$data = WhaleLogo::getData( '/wiki/logo.png', $config );
	$size = getimagesize( $path );
	if ( $data === null || $size === false || $data['source-width'] !== $size[0] || $data['source-height'] !== $size[1] ) {
		throw new RuntimeException( 'Reserve local image dimensions, including when GD is disabled.' );
	}
	foreach ( [ 'https://wiki.example/wiki/logo.png', '/images/logo.png' ] as $url ) {
		$other = WhaleLogo::getData( $url, $config );
		if ( $other === null || $other['view-box'] !== $data['view-box'] ) {
			throw new RuntimeException( 'Measure both wiki files and local upload files.' );
		}
	}
	$outside = tempnam( sys_get_temp_dir(), 'whale-outside-' );
	if ( $outside === false ) {
		throw new RuntimeException( 'Could not create the path boundary fixture.' );
	}
	$files[] = $outside;
	copy( $path, $outside );
	foreach ( [ '/wiki/../' . basename( $outside ), '/wiki/%2e%2e/' . basename( $outside ),
		'https://other.example/wiki/logo.png', '/wiki/logo.png%00' ] as $url ) {
		if ( WhaleLogo::getData( $url, $config ) !== null ) {
			throw new RuntimeException( 'Do not inspect files outside the configured local roots.' );
		}
	}

	if ( function_exists( 'imagecreatetruecolor' ) ) {
		foreach ( [ [ 0, 32, 255, 95, '0 32 256 64' ], [ 10, 20, 119, 89, '10 20 110 70' ],
			[ 128, 64, 128, 64, '128 64 1 1' ], [ 0, 0, 255, 127, '0 0 256 128' ] ] as $i => $case ) {
			[ $left, $top, $right, $bottom, $expected ] = $case;
			$image = imagecreatetruecolor( 256, 128 );
			if ( $image === false ) {
				throw new RuntimeException( 'Could not create the PNG fixture.' );
			}
			imagealphablending( $image, false );
			imagesavealpha( $image, true );
			$clear = imagecolorallocatealpha( $image, 0, 0, 0, 127 );
			$white = imagecolorallocatealpha( $image, 255, 255, 255, 0 );
			imagefilledrectangle( $image, 0, 0, 255, 127, $clear );
			imagefilledrectangle( $image, $left, $top, $right, $bottom, $white );
			$png = $directory . "/padding-$i.png";
			$files[] = $png;
			imagepng( $image, $png );
			$data = WhaleLogo::getData( "/wiki/padding-$i.png", $config );
			if ( $data === null || $data['view-box'] !== $expected ) {
				throw new RuntimeException( 'Size the logo from all visible pixels, including a single edge pixel.' );
			}
		}
		$transparent = $directory . '/empty.png';
		$files[] = $transparent;
		imagefilledrectangle( $image, 0, 0, 255, 127, $clear );
		imagepng( $image, $transparent );
		$data = WhaleLogo::getData( '/wiki/empty.png', $config );
		if ( $data === null || $data['view-box'] !== '0 0 256 128' ) {
			throw new RuntimeException( 'Keep valid dimensions for an entirely transparent image.' );
		}
		echo "PNG artwork bounds passed with GD.\n";
	} else {
		echo "Image metadata fallback passed; run with GD to check transparent padding.\n";
	}
} finally {
	foreach ( $files as $file ) {
		unlink( $file );
	}
	rmdir( $directory );
}
