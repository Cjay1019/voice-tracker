import * as cdk from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, it } from "vitest";
import { DataStack } from "../lib/data-stack.js";

function template(stage: "dev" | "prod") {
  const app = new cdk.App();
  const stack = new DataStack(app, "Data", { env: { account: "111111111111", region: "us-east-2" }, stage });
  return Template.fromStack(stack);
}

describe("DataStack", () => {
  it("creates an on-demand single table keyed by PK and SK", () => {
    const t = template("prod");
    t.resourceCountIs("AWS::DynamoDB::GlobalTable", 1);
    t.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      BillingMode: "PAY_PER_REQUEST",
      KeySchema: [
        { AttributeName: "PK", KeyType: "HASH" },
        { AttributeName: "SK", KeyType: "RANGE" },
      ],
      AttributeDefinitions: [
        { AttributeName: "PK", AttributeType: "S" },
        { AttributeName: "SK", AttributeType: "S" },
      ],
    });
  });

  it("enables point-in-time recovery", () => {
    template("prod").hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      Replicas: [Match.objectLike({ PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true } })],
    });
  });

  it("protects and retains the prod table", () => {
    const t = template("prod");
    t.hasResource("AWS::DynamoDB::GlobalTable", { DeletionPolicy: "Retain" });
    t.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      Replicas: [Match.objectLike({ DeletionProtectionEnabled: true })],
    });
  });

  it("lets the dev table be destroyed", () => {
    const t = template("dev");
    t.hasResource("AWS::DynamoDB::GlobalTable", { DeletionPolicy: "Delete" });
    t.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      Replicas: [Match.objectLike({ DeletionProtectionEnabled: false })],
    });
  });
});
