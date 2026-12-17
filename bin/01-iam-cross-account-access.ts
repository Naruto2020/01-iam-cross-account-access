#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { WorkloadStack  } from '../lib/workload-stack';
import { IdentityCenterStack } from '../lib/identity-center-stack';
import { SecurityStack } from '../lib/security-stack';
import { WorkloadGlobalEventsStack } from '../lib/workload-global-events-stack.ts';
import { AWS_REGION } from '../lib/config/accounts';

const app = new cdk.App();
new WorkloadStack (app, 'WorkloadStack', {
  /* If you don't specify 'env', this stack will be environment-agnostic.
   * Account/Region-dependent features and context lookups will not work,
   * but a single synthesized template can be deployed anywhere. */

  /* Uncomment the next line to specialize this stack for the AWS Account
   * and Region that are implied by the current CLI configuration. */
  // env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },

  /* Uncomment the next line if you know exactly what Account and Region you
   * want to deploy the stack to. */
  env: { account: '494166748570', region: AWS_REGION.eu_west_1 },

  /* For more information, see https://docs.aws.amazon.com/cdk/latest/guide/environments.html */
});

new IdentityCenterStack (app, 'IdentityCenterStack', {
  /* If you don't specify 'env', this stack will be environment-agnostic.
   * Account/Region-dependent features and context lookups will not work,
   * but a single synthesized template can be deployed anywhere. */

  /* Uncomment the next line to specialize this stack for the AWS Account
   * and Region that are implied by the current CLI configuration. */
  // env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },

  /* Uncomment the next line if you know exactly what Account and Region you
   * want to deploy the stack to. */
  env: { account: '362403300269', region: AWS_REGION.eu_west_1 },

  /* For more information, see https://docs.aws.amazon.com/cdk/latest/guide/environments.html */
});

new SecurityStack(app, 'SecurityStack', {

  env: {account: '631749621147', region: AWS_REGION.eu_west_1},
});

new WorkloadGlobalEventsStack(app, 'WorkloadGlobalEventsStack', {
  env: {
    account: '494166748570',
    region: AWS_REGION.us_east_1,
  },
});
