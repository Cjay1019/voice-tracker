import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";

export interface WebStackProps extends cdk.StackProps {
  stage: "dev" | "prod";
}

/** Static hosting and audio storage. Resources are added in the S3 stage. */
export class WebStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: WebStackProps) {
    super(scope, id, props);
  }
}
