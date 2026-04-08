import { XMLParser } from "fast-xml-parser";

function asArray<T>(value: T | T[]): T[] {
  if (value == null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

class Xbrl {
  innerObject: any;
  constructor(readonly path: string) {}
  async init() {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
    });
    const txt = await Deno.readTextFile(this.path);
    const obj = parser.parse(txt);
    this.innerObject = obj;
    return this;
  }

  get rootDir() {
    return this.path.split("/").slice(0, -1).join("/");
  }

  async xsds() {
    const rootXsdFile = asArray(this.innerObject["xbrli:xbrl"]["link:schemaRef"]).map((it) => it["@_xlink:href"])[0];
    const rootXsd = await new Xsd(`${this.rootDir}/${rootXsdFile}`).init();
    const children = await rootXsd.xsds();
    return [rootXsd, ...children];
  }
}

class Xsd {
  innerObject: any;
  constructor(readonly path: string) {}

  get rootDir() {
    if (this.path.startsWith("http")) {
      const url = new URL(this.path);
      return `${url.protocol}//${url.host}${url.pathname.split("/").slice(0, -1).join("/")}`;
    }
    return this.path.split("/").slice(0, -1).join("/");
  }

  async init() {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
    });
    const file = await (this.path.startsWith("http")
      ? fetch(this.path).then(it => it.text())
      : Deno.readTextFile(this.path));
    const obj = parser.parse(file);
    this.innerObject = obj;
    return this;
  }

  async xsds(): Promise<Xsd[]> {
    const xsds = await Promise.all(this.imports().map(it => new Xsd(it.filePath.startsWith("http") ? it.filePath : `${this.rootDir}/${it.filePath}`).init()));
    const children = await Promise.all(xsds.map(it => it.xsds()));
    return [...xsds, ...children.flat()];
  }

  imports() {
    return asArray(this.innerObject["xsd:schema"]?.["xsd:import"])
      .map((it) => ({
        namespace: it["@_namespace"] as string,
        filePath: it["@_schemaLocation"] as string,
      }));
  }
}


const xbrlPath = "data/xbrl/ソニーグループ_2024年度有価証券報告書/S100W19Q/XBRL/PublicDoc/jpcrp030000-asr-001_E01777-000_2025-03-31_01_2025-06-20.xbrl";
const xbrl = await new Xbrl(xbrlPath).init();
const xsd = await xbrl.xsds();
console.log(xsd.map(it => it.path));






// const rootDir = xbrlPath.split("/").slice(0, -1).join("/");
// const xbrlText = await Deno.readTextFile(xbrlPath);
// const parser = new XMLParser({
//   ignoreAttributes: false,
//   attributeNamePrefix: "@_",
// });
// const xbrl = parser.parse(xbrlText);
// const nsToUrl = Object.fromEntries(
//   Object.keys(xbrl["xbrli:xbrl"])
//     .filter(it => it.startsWith("@_xmlns:"))
//     .map(it => [it.replace("@_xmlns:", ""), xbrl["xbrli:xbrl"][it]])
// );
// const urlToNs = Object.fromEntries(Object.entries(nsToUrl).map(([ns, url]) => [url, ns]));

// const xsdFile = asArray(xbrl["xbrli:xbrl"]["link:schemaRef"]).map((it) => it["@_xlink:href"])[0];
// const xsdText = await Deno.readTextFile(`${rootDir}/${xsdFile}`);

// const xsd = parser.parse(xsdText);

// const xsdList = asArray(xsd["xsd:schema"]["xsd:import"]).map(it => ({
//   namespace: it["@_namespace"],
//   filePath: it["@_schemaLocation"],
// }));
// console.log(xsdList);



// console.log(namespaces);
