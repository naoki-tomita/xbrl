export type RawSchemaRef = {
  "@_xlink:href": string;
  "@_xlink:type": string;
}

export type YyyyMmDd = `${number}${number}${number}${number}-${number}${number}-${number}${number}`;


export type RawInstantPeriod = {
  "xbrli:instant": YyyyMmDd;
}
export type RawDurationPeriod = {
  "xbrli:startDate": YyyyMmDd;
  "xbrli:endDate": YyyyMmDd;
}
export type RawPeriod = RawInstantPeriod | RawDurationPeriod;

export type RawContext = {
  "xbrli:entity": {
    "xbrli:identifier": {
      "@_scheme": string;
      "#text": string;
    }
  }
  "xbrli:period": RawPeriod;
  "xbrli:scenario": {
    "xbrldi:explicitMember": {
      "@_dimension": string;
      "#text": string;
    }
  }
  "@_id": string;
}

export type RawMeasureUnit = {
  "xbrli:measure": string;
}

export type RawDivideUnit = {
  "xbrli:divide": {
    "xbrli:unitNumerator": RawMeasureUnit;
    "xbrli:unitDenominator": RawMeasureUnit;
  },
}

export type RawUnit = (RawMeasureUnit | RawDivideUnit) & { "@_id": string; }

export type RawEntity = {
  "@_contextRef": string;
  "@_unitRef": string;
  "@_decimals"?: string;
  "@_xsi:nil"?: "true" | "false";
  "#text": string;
}

export type RawEntities = {
  [key: string]: RawEntity | RawEntity[];
}

export type RawXBRL = {
  "link:schemaRef": RawSchemaRef[] | RawSchemaRef;
  "xbrli:context": RawContext[] | RawContext;
  "xbrli:unit": RawUnit[] | RawUnit;
} & RawEntities;
