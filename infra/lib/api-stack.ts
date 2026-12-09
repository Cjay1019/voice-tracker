import { resolve } from "node:path";
import * as cdk from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import { HttpJwtAuthorizer } from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import type * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as nodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import type * as s3 from "aws-cdk-lib/aws-s3";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { Construct } from "constructs";
import { routes } from "../../services/api/src/routes.js";

export interface ApiStackProps extends cdk.StackProps {
  stage: "dev" | "prod";
  table: dynamodb.ITableV2;
  audioBucket: s3.IBucket;
}

/**
 * HTTP API in front of one Lambda per route, authorized by the shared Cognito pool.
 * Routes, handler files and permissions all come from `services/api/src/routes.ts`.
 */
export class ApiStack extends cdk.Stack {
  readonly api: apigwv2.HttpApi;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { stage, table, audioBucket } = props;

    // The ID token's audience is the app client, so each stage trusts only its own client.
    const issuer = ssm.StringParameter.valueForStringParameter(this, "/platform/auth/issuer");
    const clientId = ssm.StringParameter.valueForStringParameter(
      this,
      `/platform/auth/clients/${stage === "prod" ? "voice-tracker" : "voice-tracker-dev"}`,
    );

    this.api = new apigwv2.HttpApi(this, "Api", {
      apiName: `voice-tracker-${stage}`,
      createDefaultStage: false,
      defaultAuthorizer: new HttpJwtAuthorizer("Cognito", issuer, { jwtAudience: [clientId] }),
    });

    new apigwv2.HttpStage(this, "DefaultStage", {
      httpApi: this.api,
      autoDeploy: true,
      throttle: { rateLimit: 50, burstLimit: 100 },
    });

    const environment = {
      TABLE_NAME: table.tableName,
      AUDIO_BUCKET: audioBucket.bucketName,
      NODE_OPTIONS: "--enable-source-maps",
    };

    for (const route of routes) {
      const fn = new nodejs.NodejsFunction(this, route.name, {
        entry: resolve(__dirname, `../../services/api/src/handlers/${route.name}.ts`),
        handler: "handler",
        runtime: lambda.Runtime.NODEJS_24_X,
        architecture: lambda.Architecture.ARM_64,
        memorySize: 256,
        timeout: cdk.Duration.seconds(10),
        environment,
        logGroup: new logs.LogGroup(this, `${route.name}Logs`, {
          retention: logs.RetentionDays.ONE_MONTH,
          removalPolicy: cdk.RemovalPolicy.DESTROY,
        }),
        // Bundle the AWS SDK so the deployed version matches the one the code was tested with.
        bundling: { minify: true, sourceMap: true, target: "node24", externalModules: [] },
      });

      table.grant(fn, ...route.table.map((action) => `dynamodb:${action}`));
      if (route.audio?.read) audioBucket.grantRead(fn);
      if (route.audio?.write) audioBucket.grantPut(fn);
      if (route.audio?.delete) audioBucket.grantDelete(fn);

      this.api.addRoutes({
        path: route.path,
        methods: [apigwv2.HttpMethod[route.method]],
        integration: new HttpLambdaIntegration(`${route.name}Integration`, fn),
      });
    }

    new cdk.CfnOutput(this, "ApiEndpoint", { value: this.api.apiEndpoint });
  }
}
