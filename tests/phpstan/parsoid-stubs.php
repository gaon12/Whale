<?php

namespace MediaWiki\Config {
	class Config extends \Config {
	}
}

namespace Wikimedia\Parsoid\DOM {
	class Node {
		public ?Node $parentNode = null;
		public Document $ownerDocument;

		public function appendChild( Node $node ): Node {
			return $node;
		}

		public function replaceChild( Node $new, Node $old ): Node {
			return $old;
		}
	}

	class Element extends Node {
		public function getAttribute( string $name ): string {
			return '';
		}

		public function setAttribute( string $name, string $value ): void {
		}
	}

	class Document extends Node {
		public function createElement( string $name ): Element {
			return new Element();
		}
	}

	class DocumentFragment extends Node {
	}
}

namespace Wikimedia\Parsoid\NodeData {
	class DataParsoid {
		public ?string $src = null;
	}

	class DataMw {
	}
}

namespace Wikimedia\Parsoid\Ext {
	use Wikimedia\Parsoid\DOM\DocumentFragment;
	use Wikimedia\Parsoid\DOM\Node;

	abstract class DOMProcessor {
		/** @param array<string,mixed> $options */
		public function wtPostprocess( ParsoidExtensionAPI $extApi, Node $root, array $options ): void {
		}
	}

	class ParsoidExtensionAPI {
		/** @param array<string,mixed> $options */
		public function wikitextToDOM( string $text, array $options, bool $sol ): DocumentFragment {
			return new DocumentFragment();
		}
	}
}

namespace Wikimedia\Parsoid\Core {
	use Wikimedia\Parsoid\DOM\Element;
	use Wikimedia\Parsoid\DOM\Node;

	class DOMCompat {
		/** @return list<Element> */
		public static function querySelectorAll( Node $root, string $selector ): array {
			return [];
		}

		public static function getAttribute( Element $node, string $name ): ?string {
			return null;
		}

		public static function remove( Node $node ): void {
		}
	}
}

namespace Wikimedia\Parsoid\Utils {
	use Wikimedia\Parsoid\DOM\Element;
	use Wikimedia\Parsoid\DOM\Node;
	use Wikimedia\Parsoid\NodeData\DataMw;
	use Wikimedia\Parsoid\NodeData\DataParsoid;

	class DOMDataUtils {
		public static function getDataParsoid( Element $node ): DataParsoid {
			return new DataParsoid();
		}

		public static function getDataMw( Element $node ): DataMw {
			return new DataMw();
		}

		public static function setDataParsoid( Element $node, DataParsoid $data ): void {
		}

		public static function setDataMw( Element $node, DataMw $data ): void {
		}
	}

	class DOMUtils {
		public static function isAncestorOf( Node $ancestor, Node $node ): bool {
			return true;
		}
	}

	class WTUtils {
		/** @return list<Node> */
		public static function getAboutSiblings( Node $node, ?string $about ): array {
			return [ $node ];
		}
	}
}
