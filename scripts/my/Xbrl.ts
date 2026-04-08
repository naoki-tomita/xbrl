import { XMLParser } from "fast-xml-parser";
import { YyyyMmDd, RawPeriod, RawUnit, RawXBRL, RawEntity } from "./RawXbrl.ts";

export type InstantPeriod = {
  type: "instant";
  value: YyyyMmDd;
}
export type DurationPeriod = {
  type: "duration";
  from: YyyyMmDd;
  to: YyyyMmDd;
}

export type Period = InstantPeriod | DurationPeriod;
export type Context = {
  id: string;
  period: Period;
}

export type Unit = {
  id: string;
}

type EntityBase = {
  name: string;
  namespace: string;
  contextRef: string;
  unitRef: string;
}

export type StringEntity = EntityBase & {
  type: "string";
  value: string | null;
}

export type NumberEntity = EntityBase & {
  type: "number";
  value: number | null;
}

export type Entity = StringEntity | NumberEntity;

function toArray<T>(item: T | T[]): T[] {
  return Array.isArray(item) ? item : [item];
}


export class Xbrl {
  contexts: Record<string, Context>;
  units: Record<string, Unit>;
  entities: Entity[];
  constructor(xbrl: string) {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
    });
    const json: { "xbrli:xbrl": RawXBRL } = parser.parse(xbrl);
    this.contexts = this.buildContexts(json["xbrli:xbrl"]);
    this.units = this.buildUnits(json["xbrli:xbrl"]);
    this.entities = Object.entries(json["xbrli:xbrl"])
      .filter(([key]) => !["link:schemaRef", "xbrli:context", "xbrli:unit"].includes(key) && !key.startsWith("@_"))
      .map(([key, entity]) => toArray(entity).map(it => this.toEntity(key,  it as RawEntity)))
      .flat()
      .filter((entity): entity is Entity => entity !== undefined);
  }

  buildContexts(xbrl: RawXBRL): { [key: string]: Context; } {
    const contexts = toArray(xbrl["xbrli:context"]);
    return contexts.reduce((acc, context) => ({
      ...acc,
      [context["@_id"]]: {
        id: context["@_id"],
        period: this.toPeriod(context["xbrli:period"]),
      },
    }), {} as Record<string, Context>);
  }

  buildUnits(xbrl: RawXBRL): { [key: string]: Unit; } {
    const units = toArray(xbrl["xbrli:unit"]);
    return units.reduce((acc, unit) => ({
      ...acc,
      [unit["@_id"]]: this.toUnit(unit),
    }), {} as Record<string, Unit>);
  }

  toPeriod(period: RawPeriod): Period {
    if ("xbrli:instant" in period) {
      return {
        type: "instant",
        value: period["xbrli:instant"],
      }
    } else {
      return {
        type: "duration",
        from: period["xbrli:startDate"],
        to: period["xbrli:endDate"],
      }
    }
  }

  toUnit(unit: RawUnit): Unit {
    return {
      id: unit["@_id"],
    }
  }

  toEntity(name: string, raw: RawEntity): Entity | undefined {
    try {
      if (["link:schemaRef", "xbrli:context", "xbrli:unit"].includes(name) || !("@_contextRef" in raw)) {
        return undefined;
      }
    } catch (e) {
      console.log(name, raw);
      throw e;
    }
    const value = raw["@_xsi:nil"] === "true"
      ? null
      : raw["#text"]
    const [namespace, elementName] = name.split(":");
    if (raw["@_decimals"]) {
      return {
        name: elementName,
        namespace,
        contextRef: raw["@_contextRef"],
        unitRef: raw["@_unitRef"],
        type: "number",
        value: Number(value),
      };
    } else {
      return {
        name: elementName,
        namespace,
        contextRef: raw["@_contextRef"],
        unitRef: raw["@_unitRef"],
        type: "string",
        value,
      };
    }
  }
}
