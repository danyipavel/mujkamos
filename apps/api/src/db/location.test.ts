import { describe, expect, it } from "vitest";
import { distanceBand, snapToCell } from "./location.js";

describe("snapToCell", () => {
  it("dvě blízká místa ve stejné buňce dají stejný výsledek", () => {
    expect(snapToCell(50.08712, 14.42101)).toEqual(snapToCell(50.08391, 14.42433));
  });
  it("nikdy nevrátí původní souřadnice", () => {
    const s = snapToCell(50.0875, 14.4213);
    expect(s).not.toEqual({ lat: 50.0875, lng: 14.4213 });
  });
});

describe("distanceBand", () => {
  it("vrací pásma, ne přesná čísla", () => {
    expect(distanceBand(0.3)).toBe("under_2km");
    expect(distanceBand(12)).toBe("under_25km");
    expect(distanceBand(400)).toBe("over_50km");
  });
});
