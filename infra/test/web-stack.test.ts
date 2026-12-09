import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { WebStack } from "../lib/web-stack.js";

describe("WebStack", () => {
  it("synthesizes", () => {
    const app = new cdk.App();
    const stack = new WebStack(app, "Test", {
      env: { account: "111111111111", region: "us-east-2" },
      stage: "dev",
    });
    expect(Template.fromStack(stack).toJSON()).toBeDefined();
  });
});
