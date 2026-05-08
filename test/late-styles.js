import assert from "assert";
import ePub from "../src/epub";

// Applications change the look of a chapter in a content hook, which runs when
// the chapter has been laid out already.
describe("Styles added by a content hook", function() {
	this.timeout(20000);

	const WIDTH = 1000;
	let element, book, rendition;

	beforeEach(async function() {
		element = document.createElement("div");
		element.style.cssText = `width: ${WIDTH}px; height: 500px`;
		document.body.appendChild(element);
		book = ePub("/fixtures/alice/OPS/package.opf");
		await book.opened;
		rendition = book.renderTo(element, { width: WIDTH, height: 500 });
		rendition.hooks.content.register((contents) => contents.addStylesheetCss("body { font-size: 48px !important }", "large"));
	});

	afterEach(function() {
		book.destroy();
		element.remove();
	});

	const container = () => element.querySelector(".epub-container");

	it("count when a place near the end of a chapter is opened", async function() {
		await rendition.display(3);
		const [contents] = rendition.getContents();
		const paragraphs = contents.document.querySelectorAll("p");
		const cfi = contents.cfiFromNode(paragraphs[paragraphs.length - 1]);

		await rendition.display(0);
		await rendition.display(cfi);
		const shown = element.querySelector("iframe").contentDocument.querySelectorAll("p");
		const { left } = shown[shown.length - 1].getBoundingClientRect();
		assert.equal(container().scrollLeft, Math.floor(left / WIDTH) * WIDTH);
	});

	it("count when the end of the previous chapter is opened", async function() {
		await rendition.display(4);
		await rendition.prev();
		const shown = element.querySelector("iframe").contentDocument.querySelectorAll("p");
		const { right } = shown[shown.length - 1].getBoundingClientRect();
		assert.equal(container().scrollLeft, Math.floor(right / WIDTH) * WIDTH);
	});

	it("do not keep the chapter from showing when the hook fails", async function() {
		rendition.hooks.content.register(() => Promise.reject(new Error("failed on purpose")));
		await rendition.display(3);
		assert.equal(element.querySelector(".epub-view").style.visibility, "visible");
	});
});
