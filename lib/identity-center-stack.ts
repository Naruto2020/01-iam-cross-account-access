import * as cdk from 'aws-cdk-lib/core';
import { Construct } from 'constructs';
import { aws_sso as sso } from 'aws-cdk-lib';
import { AWS_ACCOUNTS, IDENTITY_CENTER, securityAudit_inlinePolicy_version} from './config/accounts';

export class IdentityCenterStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const inlinePolicy =  {
      Version: securityAudit_inlinePolicy_version,
      Statement: [
        {
          Effect: 'Allow',
          Action: 'sts:AssumeRole',
          Resource: `arn:aws:iam::${AWS_ACCOUNTS.WORKLOAD}:role/SecurityAuditRole`,
        },
      ],
    };

    const securityAuditAccess1 = new sso.CfnPermissionSet(this, 'SecurityAuditAccess1', {
      instanceArn: IDENTITY_CENTER.INSTANCE_ARN,
      name: 'SecurityAuditAccess1',
      description: 'Allows Security Admin to assume the SecurityAuditRole in the Workload account',
      inlinePolicy: inlinePolicy,

    });

    const securityAuditAccess1Assignment = new sso.CfnAssignment(this, 'SecurityAuditAccess1Assignment', {
      instanceArn: IDENTITY_CENTER.INSTANCE_ARN,
      permissionSetArn: securityAuditAccess1.attrPermissionSetArn,
      principalId: IDENTITY_CENTER.principalId,
      principalType: 'USER',
      targetId: AWS_ACCOUNTS.SECURITY ,
      targetType: 'AWS_ACCOUNT',
    });  
  }
}


