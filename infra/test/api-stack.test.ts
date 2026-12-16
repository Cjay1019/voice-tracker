import * as cdk from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";
import { routes } from "../../services/api/src/routes.js";
import { ApiStack } from "../lib/api-stack.js";

const env = { account: "111111111111", region: "us-east-2" };

let template: Template;
let prodClientTemplate: Template;

function build(stage: "dev" | "prod") {
  // Skips esbuild bundling so the tests only exercise the stack definition.
  const app = new cdk.App({ context: { "aws:cdk:bundling-stacks": [] } });
  return Template.fromStack(new ApiStack(app, "Api", { env, stage }));
}

beforeAll(() => {
  template = build("prod");
  prodClientTemplate = template;
});

/** All IAM actions granted to the function created for `name`. */
function actionsFor(t: Template, name: string): string[] {
  const policies = Object.values(t.findResources("AWS::IAM::Policy")).filter((policy) =>
    (policy.Properties.Roles as { Ref: string }[]).some((role) => role.Ref.startsWith(`${name}ServiceRole`)),
  );
  return policies
    .flatMap((policy) => policy.Properties.PolicyDocument.Statement as { Action: string | string[] }[])
    .flatMap((statement) => statement.Action);
}

describe("ApiStack functions", () => {
  it("creates one function per route on Node 24 / arm64 with the table and bucket in its environment", () => {
    template.resourceCountIs("AWS::Lambda::Function", routes.length);
    template.allResourcesProperties("AWS::Lambda::Function", {
      Runtime: "nodejs24.x",
      Architectures: ["arm64"],
      Environment: { Variables: Match.objectLike({ TABLE_NAME: Match.anyValue(), AUDIO_BUCKET: Match.anyValue() }) },
    });
  });

  it("gives every function and log group a readable name", () => {
    const names = Object.values(template.findResources("AWS::Lambda::Function")).map((f) => f.Properties.FunctionName);
    expect(names.sort()).toEqual(
      [
        "voice-tracker-prod-create-character",
        "voice-tracker-prod-delete-character",
        "voice-tracker-prod-get-me",
        "voice-tracker-prod-list-characters",
        "voice-tracker-prod-update-character",
        "voice-tracker-prod-update-me",
      ].sort(),
    );
    const logs = Object.values(template.findResources("AWS::Logs::LogGroup")).map((l) => l.Properties.LogGroupName);
    expect(logs.sort()).toEqual(names.map((n) => `/aws/lambda/${n}`).sort());
  });

  it("points at the table and audio bucket by name", () => {
    template.allResourcesProperties("AWS::Lambda::Function", {
      Environment: { Variables: Match.objectLike({ TABLE_NAME: "voice-tracker-prod", AUDIO_BUCKET: "voice-tracker-prod-audio" }) },
    });
  });

  it("keeps logs for a month", () => {
    template.resourceCountIs("AWS::Logs::LogGroup", routes.length);
    template.allResourcesProperties("AWS::Logs::LogGroup", { RetentionInDays: 30 });
  });
});

describe("ApiStack authorization", () => {
  it("requires a valid Cognito JWT on every route", () => {
    template.resourceCountIs("AWS::ApiGatewayV2::Route", routes.length);
    template.allResourcesProperties("AWS::ApiGatewayV2::Route", {
      AuthorizationType: "JWT",
      AuthorizerId: Match.anyValue(),
    });
  });

  it("trusts the platform issuer and only this stage's app client", () => {
    template.hasResourceProperties("AWS::ApiGatewayV2::Authorizer", {
      AuthorizerType: "JWT",
      JwtConfiguration: { Issuer: Match.anyValue(), Audience: [Match.anyValue()] },
    });
    expect(Object.keys(template.toJSON().Parameters).join()).toContain("platformauthclientsvoicetracker");
    expect(Object.keys(build("dev").toJSON().Parameters).join()).toContain("platformauthclientsvoicetrackerdev");
    expect(Object.keys(prodClientTemplate.toJSON().Parameters).join()).not.toContain("voicetrackerdev");
  });

  it("throttles the stage", () => {
    template.hasResourceProperties("AWS::ApiGatewayV2::Stage", {
      DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 },
    });
  });
});

describe("ApiStack least privilege", () => {
  const dynamoActions = (name: string) => actionsFor(template, name).filter((a) => a.startsWith("dynamodb:")).sort();

  it("grants each handler exactly the DynamoDB actions it uses", () => {
    expect(dynamoActions("getMe")).toEqual(["dynamodb:GetItem", "dynamodb:PutItem"]);
    expect(dynamoActions("updateMe")).toEqual(["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem"]);
    expect(dynamoActions("listCharacters")).toEqual(["dynamodb:Query"]);
    expect(dynamoActions("createCharacter")).toEqual(["dynamodb:PutItem"]);
    expect(dynamoActions("updateCharacter")).toEqual(["dynamodb:UpdateItem"]);
    expect(dynamoActions("deleteCharacter")).toEqual(["dynamodb:DeleteItem"]);
  });

  it("lets the list handler read audio but not write it", () => {
    const actions = actionsFor(template, "listCharacters");

    expect(actions).toContain("s3:GetObject*");
    expect(actions).not.toContain("s3:PutObject");
    expect(actions).not.toContain("s3:DeleteObject*");
  });

  it("lets the create handler write audio but not read or delete it", () => {
    const actions = actionsFor(template, "createCharacter");

    expect(actions).toContain("s3:PutObject");
    expect(actions).not.toContain("s3:GetObject*");
    expect(actions).not.toContain("s3:DeleteObject*");
  });

  it("lets only the delete handler delete audio", () => {
    expect(actionsFor(template, "deleteCharacter")).toContain("s3:DeleteObject*");
    for (const route of routes.filter((r) => r.name !== "deleteCharacter")) {
      expect(actionsFor(template, route.name), route.name).not.toContain("s3:DeleteObject*");
    }
  });

  it("gives the profile handlers no audio access", () => {
    for (const name of ["getMe", "updateMe"]) {
      expect(actionsFor(template, name).filter((a) => a.startsWith("s3:")), name).toEqual([]);
    }
  });
});
