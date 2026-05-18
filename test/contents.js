import assert from 'assert';
import Contents from '../src/contents';

const PAGE = 400;
const GAP = 20;
const LINE = "<p>The quick brown fox jumps over the lazy dog and runs away.</p>";
const HIDDEN = '<h2 style="position:absolute;left:-999em">Imprint</h2>';

describe('Contents', function() {

	let opened = [];

	// Lay markup out in columns, one per page, as paginated mode does
	function paginate(body, dir) {
		const iframe = document.createElement("iframe");
		iframe.style.cssText = `width:${PAGE}px;height:300px;border:0`;
		document.body.appendChild(iframe);
		const doc = iframe.contentDocument;
		doc.open();
		doc.write(`<!DOCTYPE html><html><head><title>t</title></head><body>${body}</body></html>`);
		doc.close();
		const contents = new Contents(doc, doc.body, "/6/2", 0);
		opened.push({ iframe, contents });
		contents.columns(PAGE, 300, PAGE - GAP, GAP, dir);
		return contents;
	}

	// How IframeView.expand() turns the text width into pages
	const pages = (contents) => Math.ceil(contents.textWidth() / PAGE);

	afterEach(function() {
		opened.forEach(({ iframe, contents }) => {
			contents.destroy();
			iframe.remove();
		});
		opened = [];
	});

	describe('direction', function() {

		const directions = (contents, ...selectors) => selectors.map((selector) =>
			contents.window.getComputedStyle(contents.document.querySelector(selector)).direction);

		it("should put the columns in order from right to left, but leave the text as it is", function() {
			const contents = paginate(LINE.repeat(60) + '<p id="rtl" dir="rtl">x</p>', "rtl");
			assert.deepEqual( directions(contents, "body", "p", "#rtl"), ["rtl", "ltr", "rtl"] );
			const [first, last] = [contents.document.body.firstElementChild, contents.document.body.lastElementChild];
			assert.ok( last.getBoundingClientRect().right < first.getBoundingClientRect().left );

			// Again, as when the window changes its size
			contents.columns(PAGE, 300, PAGE - GAP, GAP, "rtl");
			assert.deepEqual( directions(contents, "body", "p", "#rtl"), ["rtl", "ltr", "rtl"] );
		});

		it("should leave text alone that is read from right to left", function() {
			const contents = paginate(`<style>body { direction: rtl }</style>${LINE}`, "rtl");
			assert.deepEqual( directions(contents, "body", "p"), ["rtl", "rtl"] );
		});
	});

	describe('textWidth', function() {

		it("should not add pages for text hidden off the left edge", function() {
			assert.equal( pages(paginate(LINE)), 1 );
			assert.equal( pages(paginate(HIDDEN + LINE)), 1 );
		});

		it("should count the same pages with and without hidden text in a long chapter", function() {
			const plain = pages(paginate(LINE.repeat(60)));
			assert.ok( plain > 3, `long chapter has several pages (${plain})` );
			assert.equal( pages(paginate(HIDDEN + LINE.repeat(60))), plain );
		});

		it("should not add a page when the text fills the column exactly", function() {
			const contents = paginate(LINE.repeat(3));
			assert.equal( contents.textWidth(), PAGE );
			assert.equal( pages(contents), 1 );
		});

		it("should cover every column of a long chapter", function() {
			const contents = paginate(LINE.repeat(60));
			const last = contents.document.body.lastElementChild.getBoundingClientRect();
			assert.ok( contents.textWidth() >= Math.floor(last.right), "width reaches the last column" );
			assert.equal( pages(contents), Math.ceil(last.right / PAGE) );
		});

		it("should count every page of a right-to-left chapter", function() {
			const contents = paginate(LINE.repeat(60), "rtl");
			const last = contents.document.body.lastElementChild.getBoundingClientRect();
			assert.ok( last.left < 0, "columns run to the left" );
			assert.equal( pages(contents), Math.ceil((PAGE - last.left) / PAGE) );
		});

	});

});
