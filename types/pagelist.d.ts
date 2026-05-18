export interface PageListItem {
  href: string,
  page: string,
  cfi?: string,
  packageUrl?: string
}

export default class Pagelist {
  constructor(xml: XMLDocument);

  parse(xml: XMLDocument): Array<PageListItem>;

  /** The name of the page, such as "iv", or -1 if it isn't known. */
  pageFromCfi(cfi: string): string | number;

  cfiFromPage(pg: string): string | number;

  hrefFromPage(pg: string): string | undefined;

  pageFromPercentage(percent: number): number;

  percentageFromPage(pg: number): number;

  destroy(): void;

  private parseNav(navHtml: Node): Array<PageListItem>;

  private item(item: Node): PageListItem;

  private process(pageList: Array<PageListItem>): void;

}
