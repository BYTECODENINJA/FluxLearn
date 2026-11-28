import { describe, it, expect } from "vitest";
import { redactUri } from "../connection.js";

describe("redactUri", () => {
  it("redacts password in standard mongodb uri", () => {
    const uri = "mongodb://user:supersecret@localhost:27017/fluxlearn";
    expect(redactUri(uri)).toBe(
      "mongodb://user:******@localhost:27017/fluxlearn"
    );
  });

  it("redacts password in mongodb+srv uri with query params", () => {
    const uri =
      "mongodb+srv://admin:pass123@cluster0.mongodb.net/fluxlearn?retryWrites=true&w=majority";
    expect(redactUri(uri)).toBe(
      "mongodb+srv://admin:******@cluster0.mongodb.net/fluxlearn?retryWrites=true&w=majority"
    );
  });

  it("handles URIs without passwords", () => {
    const uri = "mongodb://localhost:27017/fluxlearn";
    expect(redactUri(uri)).toBe("mongodb://localhost:27017/fluxlearn");
  });
});
