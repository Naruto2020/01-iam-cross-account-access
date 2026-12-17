import * as cdk from 'aws-cdk-lib/core';
import { Construct } from 'constructs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { createWorkloadRolePolicies } from './policies/workload-role-policy';
import { createSecurityAuditPolicies } from './policies/security-audit-policy';
import { AWS_ACCOUNTS, AWS_REGION } from './config/accounts';
import { cloudtrailConstruct } from './constructs/cloudtrail/cloudtrail-construct';
import { createEventBridgeForwardingPolicy } from './policies/eventbridge-bus-policy';
import { securityAuditEventPattern } from './event-patterns/security-audit-event-pattern';
import * as events from 'aws-cdk-lib/aws-events';

// import * as sqs from 'aws-cdk-lib/aws-sqs';

export class WorkloadStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props?: cdk.StackProps) {
        super(scope, id, props);

        const bucket = new s3.Bucket(this, 'CrossAccountBucket', {
            
            blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
            encryption: s3.BucketEncryption.S3_MANAGED,
            enforceSSL: true,
            versioned: true,
        });

        const workloadRole = new iam.Role(this, "WorkloadRole", {
            assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
        });

        const workloadPolicies = createWorkloadRolePolicies(bucket);

        workloadRole.addToPolicy(workloadPolicies.s3Policy);
        workloadRole.addToPolicy(workloadPolicies.listBucketPolicy);

        const securityAuditRole = new iam.Role(this, 'SecurityAuditRole' , {
            roleName: 'SecurityAuditRole',
            assumedBy: new iam.ArnPrincipal(
                `arn:aws:iam::${AWS_ACCOUNTS.SECURITY}:role/aws-reserved/sso.amazonaws.com/${AWS_REGION.eu_west_1}/AWSReservedSSO_SecurityAuditAccess1_e3eb392ce853a23b`
            ),
        });


        const securityAuditRolePolicies = createSecurityAuditPolicies(bucket);


        securityAuditRole.addToPolicy(securityAuditRolePolicies.s3SecurityAuditPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.iamListRolesPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.iamInspectRolesPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeInstancesPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeSecurityGroupsPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeNetworkInterfacesPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeVpcsPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeSubnetsPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeRouteTablesPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeNetworkAclsPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeInternetGatewaysPolicy);
        securityAuditRole.addToPolicy(securityAuditRolePolicies.listAllBucketsPolicy);    
        securityAuditRole.addToPolicy(securityAuditRolePolicies.ec2DescribeSecurityGroupRulesPolicy);

        const auditBucket = s3.Bucket.fromBucketName(
            this,
            'AuditBucket',
            'cloudtrail-audit-631749621147-euw1-v2'
        );

        cloudtrailConstruct(this, auditBucket);

        const eventBridgeForwardingRole = new iam.Role(this, 'EventBridgeForwardingRole', {
            roleName: 'EventBridgeForwardingRole',
            assumedBy: new iam.ServicePrincipal("events.amazonaws.com"),
        });

        const securityEventBusArn =
            `arn:aws:events:${AWS_REGION.eu_west_1}:${AWS_ACCOUNTS.SECURITY}:event-bus/central-security-event-bus-v2`

        const forwardingRole = createEventBridgeForwardingPolicy(securityEventBusArn)

        eventBridgeForwardingRole.addToPolicy(forwardingRole)

        new events.CfnRule(this, 'SecurityAuditRule', {
            eventPattern: securityAuditEventPattern,
            state: 'ENABLED',

            targets: [
                {
                    id: 'SecurityEventBusTarget',
                    arn: securityEventBusArn,
                    roleArn: eventBridgeForwardingRole.roleArn,
                },
            ],
        });
    }
}

