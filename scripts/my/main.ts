import { Entity, Xbrl } from "./xbrl.ts";

const txt = await Deno.readTextFile("data/xbrl/ソニーグループ_2024年度有価証券報告書/S100W19Q/XBRL/PublicDoc/jpcrp030000-asr-001_E01777-000_2025-03-31_01_2025-06-20.xbrl");
const xbrl = new Xbrl(txt);
console.log(`"name","namespace","contextRef","unitRef","type","value"`);
xbrl.entities.map(toCsv).forEach(it => console.log(it));

function toCsv(entity: Entity) {
  return `"${entity.name}","${entity.namespace}","${entity.contextRef}","${entity.unitRef}","${entity.type}","${entity.value}"`;
}
