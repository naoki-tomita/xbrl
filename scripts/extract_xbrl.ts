import { XMLParser } from "fast-xml-parser";
import { dirname, join, resolve } from "@std/path";

type ContextInfo = {
  id: string;
  entityIdentifier?: string;
  periodType: "instant" | "duration" | "unknown";
  instant?: string;
  startDate?: string;
  endDate?: string;
  dimensions: Record<string, string>;
};

type UnitInfo = {
  id: string;
  measure?: string;
};

type Fact = {
  concept: string;
  label?: string;
  contextRef?: string;
  unitRef?: string;
  decimals?: string;
  value: string;
  context?: ContextInfo;
  unit?: UnitInfo;
};

function usage(): never {
  console.error(
    "Usage: deno task extract <path-to-xbrl>",
  );
  Deno.exit(1);
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseArgs(args: string[]) {
  if (args.length === 0) usage();

  const options = {
    filePath: "",
  };

  let i = 0;
  options.filePath = args[i++] ?? "";

  if (i < args.length) {
    throw new Error(`Unknown option: ${args[i]}`);
  }

  return options;
}

function parseContext(context: Record<string, unknown>): ContextInfo {
  const id = String(context["@_id"] ?? "");

  const entity = isPlainObject(context["xbrli:entity"]) ? context["xbrli:entity"] : undefined;
  const identifier =
    entity && isPlainObject(entity["xbrli:identifier"])
      ? String(entity["xbrli:identifier"]["#text"] ?? "")
      : undefined;

  const period = isPlainObject(context["xbrli:period"]) ? context["xbrli:period"] : undefined;

  const instant = period ? period["xbrli:instant"] : undefined;
  const startDate = period ? period["xbrli:startDate"] : undefined;
  const endDate = period ? period["xbrli:endDate"] : undefined;

  let periodType: ContextInfo["periodType"] = "unknown";
  if (instant !== undefined) periodType = "instant";
  if (startDate !== undefined && endDate !== undefined) periodType = "duration";

  const dimensions: Record<string, string> = {};
  const scenario = isPlainObject(context["xbrli:scenario"])
    ? context["xbrli:scenario"]
    : undefined;
  if (scenario) {
    for (const member of asArray(scenario["xbrldi:explicitMember"] as unknown)) {
      if (isPlainObject(member)) {
        const axis = String(member["@_dimension"] ?? "");
        const dimValue = String(member["#text"] ?? "");
        if (axis) dimensions[axis] = dimValue;
      }
    }
  }

  return {
    id,
    entityIdentifier: identifier,
    periodType,
    instant: instant ? String(instant) : undefined,
    startDate: startDate ? String(startDate) : undefined,
    endDate: endDate ? String(endDate) : undefined,
    dimensions,
  };
}

function parseUnit(unit: Record<string, unknown>): UnitInfo {
  const id = String(unit["@_id"] ?? "");
  const measure = unit["xbrli:measure"];
  return {
    id,
    measure: measure ? String(measure) : undefined,
  };
}

function qnameToConceptId(qname: string): string {
  const idx = qname.indexOf(":");
  if (idx < 0) return qname;
  const prefix = qname.slice(0, idx);
  const localName = qname.slice(idx + 1);
  return `${prefix}_${localName}`;
}

function getTextValue(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (isPlainObject(value) && value["#text"] !== undefined) {
    return String(value["#text"]);
  }
  return undefined;
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await Deno.stat(path);
    return true;
  } catch {
    return false;
  }
}

async function resolveTaxonomyUrlToLocalPath(url: string, workspaceRoot: string): Promise<string | undefined> {
  const marker = "/taxonomy/";
  const idx = url.indexOf(marker);
  if (idx < 0) return undefined;

  const rel = url.slice(idx + marker.length);
  const candidates: string[] = [];

  // Preferred layout: resources/taxonomy/bundles/<year>
  const bundlesRoot = join(workspaceRoot, "resources", "taxonomy", "bundles");
  if (await fileExists(bundlesRoot)) {
    for await (const entry of Deno.readDir(bundlesRoot)) {
      if (entry.isDirectory) {
        candidates.push(join(bundlesRoot, entry.name, rel));
      }
    }
  }

  // Backward compatibility with legacy top-level taxonomy_* layout
  for await (const entry of Deno.readDir(workspaceRoot)) {
    if (entry.isDirectory && entry.name.startsWith("taxonomy_")) {
      candidates.push(join(workspaceRoot, entry.name, rel));
    }
  }

  // Prefer newer taxonomy bundles because they usually include older required branches.
  candidates.sort().reverse();
  for (const p of candidates) {
    if (await fileExists(p)) return p;
  }
  return undefined;
}

async function resolveLinkbaseHrefToPath(
  href: string,
  xsdDir: string,
  workspaceRoot: string,
): Promise<string | undefined> {
  if (href.startsWith("http://disclosure.edinet-fsa.go.jp/taxonomy/")) {
    return await resolveTaxonomyUrlToLocalPath(href, workspaceRoot);
  }

  if (/^https?:\/\//i.test(href)) {
    return undefined;
  }

  return resolve(xsdDir, href);
}

function collectLabelLinkbaseHrefs(xsdDoc: Record<string, unknown>): string[] {
  const schema = isPlainObject(xsdDoc["xsd:schema"])
    ? xsdDoc["xsd:schema"]
    : isPlainObject(xsdDoc["schema"])
    ? xsdDoc["schema"]
    : undefined;
  if (!schema) return [];

  const annotation = isPlainObject(schema["xsd:annotation"])
    ? schema["xsd:annotation"]
    : isPlainObject(schema["annotation"])
    ? schema["annotation"]
    : undefined;
  if (!annotation) return [];

  const appinfo = isPlainObject(annotation["xsd:appinfo"])
    ? annotation["xsd:appinfo"]
    : isPlainObject(annotation["appinfo"])
    ? annotation["appinfo"]
    : undefined;
  if (!appinfo) return [];

  const refs = asArray(appinfo["link:linkbaseRef"] as unknown).filter(isPlainObject);
  const result: string[] = [];

  for (const ref of refs) {
    const href = ref["@_xlink:href"] ? String(ref["@_xlink:href"]) : "";
    if (!href) continue;
    if (!href.includes("_lab.xml")) continue;
    if (href.includes("_lab-en.xml")) continue;
    result.push(href);
  }

  return result;
}

function parseLabelMapFromLinkbase(linkbaseDoc: Record<string, unknown>): Map<string, string> {
  const map = new Map<string, string>();

  const root = isPlainObject(linkbaseDoc["link:linkbase"])
    ? linkbaseDoc["link:linkbase"]
    : isPlainObject(linkbaseDoc["linkbase"])
    ? linkbaseDoc["linkbase"]
    : undefined;
  if (!root) return map;

  const labelLinks = asArray(root["link:labelLink"] as unknown).filter(isPlainObject);

  for (const labelLink of labelLinks) {
    const locByLabel = new Map<string, string>();
    const textByLabel = new Map<string, string>();

    for (const loc of asArray(labelLink["link:loc"] as unknown).filter(isPlainObject)) {
      const label = String(loc["@_xlink:label"] ?? "");
      const href = String(loc["@_xlink:href"] ?? "");
      const hash = href.indexOf("#");
      if (!label || hash < 0) continue;
      locByLabel.set(label, href.slice(hash + 1));
    }

    for (const label of asArray(labelLink["link:label"] as unknown).filter(isPlainObject)) {
      const resourceLabel = String(label["@_xlink:label"] ?? "");
      const role = String(label["@_xlink:role"] ?? "");
      if (!resourceLabel) continue;
      if (role && !role.endsWith("/label")) continue;
      const text = getTextValue(label["#text"]);
      if (!text) continue;
      if (!textByLabel.has(resourceLabel)) {
        textByLabel.set(resourceLabel, text);
      }
    }

    for (const arc of asArray(labelLink["link:labelArc"] as unknown).filter(isPlainObject)) {
      const from = String(arc["@_xlink:from"] ?? "");
      const to = String(arc["@_xlink:to"] ?? "");
      if (!from || !to) continue;
      const conceptId = locByLabel.get(from);
      const text = textByLabel.get(to);
      if (!conceptId || !text) continue;
      if (!map.has(conceptId)) {
        map.set(conceptId, text);
      }
    }
  }

  return map;
}

async function loadLabelMapForXbrl(
  xbrlPath: string,
  root: Record<string, unknown>,
  parser: XMLParser,
): Promise<Map<string, string>> {
  const labels = new Map<string, string>();

  const schemaRef = isPlainObject(root["link:schemaRef"])
    ? root["link:schemaRef"]
    : asArray(root["link:schemaRef"] as unknown).find(isPlainObject);
  const schemaHref = schemaRef && schemaRef["@_xlink:href"]
    ? String(schemaRef["@_xlink:href"])
    : "";
  if (!schemaHref) return labels;

  const workspaceRoot = Deno.cwd();
  const xbrlDir = dirname(resolve(xbrlPath));
  const xsdPath = resolve(xbrlDir, schemaHref);
  if (!(await fileExists(xsdPath))) return labels;

  const xsdXml = await Deno.readTextFile(xsdPath);
  const xsdDoc = parser.parse(xsdXml);
  const linkbaseHrefs = collectLabelLinkbaseHrefs(xsdDoc);
  const xsdDir = dirname(xsdPath);

  for (const href of linkbaseHrefs) {
    const path = await resolveLinkbaseHrefToPath(href, xsdDir, workspaceRoot);
    if (!path || !(await fileExists(path))) continue;

    const labXml = await Deno.readTextFile(path);
    const labDoc = parser.parse(labXml);
    const partial = parseLabelMapFromLinkbase(labDoc);
    for (const [k, v] of partial.entries()) {
      if (!labels.has(k)) labels.set(k, v);
    }
  }

  return labels;
}

function extractFacts(
  root: Record<string, unknown>,
  contextMap: Map<string, ContextInfo>,
  unitMap: Map<string, UnitInfo>,
  labelMap: Map<string, string>,
): Fact[] {
  const facts: Fact[] = [];

  for (const [name, raw] of Object.entries(root)) {
    if (name.startsWith("@_")) continue;
    if (name === "link:schemaRef") continue;
    if (name === "xbrli:context") continue;
    if (name === "xbrli:unit") continue;

    for (const entry of asArray(raw as unknown)) {
      if (!isPlainObject(entry)) continue;

      const contextRef = entry["@_contextRef"] ? String(entry["@_contextRef"]) : undefined;
      const value = entry["#text"] !== undefined ? String(entry["#text"]) : "";

      if (!contextRef || value === "") continue;

      const unitRef = entry["@_unitRef"] ? String(entry["@_unitRef"]) : undefined;
      const decimals = entry["@_decimals"] ? String(entry["@_decimals"]) : undefined;
      const label = labelMap.get(qnameToConceptId(name));

      facts.push({
        concept: name,
        label,
        contextRef,
        unitRef,
        decimals,
        value,
        context: contextMap.get(contextRef),
        unit: unitRef ? unitMap.get(unitRef) : undefined,
      });
    }
  }

  return facts;
}

async function main() {
  try {
    const { filePath } = parseArgs(Deno.args);
    const xml = await Deno.readTextFile(filePath);

    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      parseTagValue: false,
      trimValues: false,
    });

    const doc = parser.parse(xml);
    const root = doc["xbrli:xbrl"];
    if (!isPlainObject(root)) {
      throw new Error("Not a valid XBRL instance: xbrli:xbrl root not found");
    }

    const contexts = asArray(root["xbrli:context"]).filter(isPlainObject).map(parseContext);
    const units = asArray(root["xbrli:unit"]).filter(isPlainObject).map(parseUnit);

    const contextMap = new Map(contexts.map((c) => [c.id, c]));
    const unitMap = new Map(units.map((u) => [u.id, u]));
    const labelMap = await loadLabelMapForXbrl(filePath, root, parser);

    const facts = extractFacts(root, contextMap, unitMap, labelMap);

    const payload = {
      source: filePath,
      totalFacts: facts.length,
      facts,
    };

    const json = JSON.stringify(payload);
    console.log(json);
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    Deno.exit(1);
  }
}

main();
