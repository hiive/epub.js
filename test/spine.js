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

	// Books use linear="no" for covers and notes, but also for whole chapters
	// that nothing links to. Skipping those would hide them from the reader.
	describe('with items marked linear="no"', function() {
		const spine = unpack(`
			<itemref idref="one" linear="no"/><itemref idref="two"/><itemref idref="one" linear="no"/>
			<itemref idref="two" linear="no"/><itemref idref="one"/><itemref idref="two" linear="no"/>`);
		const walk = (from, step) => {
			const indexes = [];
			for (let section = from; section; section = section[step]()) indexes.push(section.index);
			return indexes;
		};

		it('should go through all of them in order, both ways', function() {
			assert.deepEqual( walk(spine.get(0), "next"), [0, 1, 2, 3, 4, 5] );
			assert.deepEqual( walk(spine.get(5), "prev"), [5, 4, 3, 2, 1, 0] );
		});

		it('should start and end with them', function() {
			assert.equal( spine.get().index, 0 );
			assert.equal( spine.first().index, 0 );
			assert.equal( spine.last().index, 5 );
		});

		it('should still say which they are', function() {
			assert.deepEqual( spine.spineItems.map(({ linear }) => linear), [false, true, false, false, true, false] );
		});
	});

});
