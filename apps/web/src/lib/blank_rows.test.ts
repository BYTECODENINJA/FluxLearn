import { describe, expect, it } from "vitest";
import type { ResolverOptions } from "react-hook-form";
import { createRouteSchema } from "@fluxlearn/validation/operations";
import { ignoreBlankRows } from "./blank_rows";
import { schemaResolver } from "./form";

interface RouteValues {
  name: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  capacity: number;
  stops: { name: string; time: string }[];
}

const resolver = ignoreBlankRows(
  schemaResolver<RouteValues>(createRouteSchema),
  "stops",
  (stop) => stop.name.trim() === "" && stop.time.trim() === ""
);
const options = {
  fields: {},
  shouldUseNativeValidation: false,
} as ResolverOptions<RouteValues>;

function route(stops: RouteValues["stops"]): RouteValues {
  return {
    name: "North loop",
    vehicleNumber: "",
    driverName: "",
    driverPhone: "",
    capacity: 40,
    stops,
  };
}

describe("ignoreBlankRows (transport stops)", () => {
  it("saves a route whose only stop row was left empty", async () => {
    const res = await resolver(
      route([{ name: "", time: "" }]),
      undefined,
      options
    );
    expect(res.errors).toEqual({});
    expect((res.values as RouteValues).stops).toEqual([]);
  });

  it("drops blank rows between filled ones", async () => {
    const res = await resolver(
      route([
        { name: "Market Square", time: "07:30" },
        { name: " ", time: "" },
        { name: "Old Mill", time: "" },
      ]),
      undefined,
      options
    );
    expect(res.errors).toEqual({});
    expect((res.values as RouteValues).stops.map((s) => s.name)).toEqual([
      "Market Square",
      "Old Mill",
    ]);
  });

  it("still requires a name on a row with a time, reported at that row", async () => {
    const res = await resolver(
      route([
        { name: "", time: "" },
        { name: "", time: "07:45" },
      ]),
      undefined,
      options
    );
    expect(res.errors.stops?.[0]).toBeUndefined();
    expect(res.errors.stops?.[1]?.name).toBeDefined();
  });
});
