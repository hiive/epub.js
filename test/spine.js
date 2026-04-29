import assert from 'assert';
import Packaging from '../src/packaging';
import Spine from '../src/spine';

describe('Spine', function() {

	function unpack(itemrefs) {
		const opf = new DOMParser().parseFromString(`<?xml version="1.0"?>
			<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
				<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>t</dc:title></metadata>
				<manifest>
					<item id="one" href="one.xhtml" media-type="application/xhtml+xml"/>
					<item id="two" href="two.xhtml" media-type="application/xhtml+xml"/>
				</manifest>
				<spine>${itemrefs}</spine>
			</package>`, "application/xml");
		const spine = new Spine();
		spine.unpack(new Packaging(opf), (href) => href, (href) => href);
		return spine;
	}

	// A CFI's [id] names the itemref itself, not the manifest item it points to
	it('should use the id of the itemref in the chapter part of a CFI', function() {
		const spine = unpack('<itemref idref="one" id="ref-one"/><itemref idref="two"/>');
		assert.equal( spine.get(0).cfiBase, "/6/2[ref-one]" );
		assert.equal( spine.get(1).cfiBase, "/6/4" );
	});

});
