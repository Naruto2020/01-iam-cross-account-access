import * as cdk from 'aws-cdk-lib/core';
import { Construct } from 'constructs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Duration } from 'aws-cdk-lib';
import { createAuditLogRolePolicies } from './policies/audit-bucket-policy';
import { createEventBusPolicy } from './policies/eventbridge-bus-policy';
import * as events from 'aws-cdk-lib/aws-events';
import {
    cloudTrailMonitoringEventPattern,
    iamMonitoringEventPattern,
} from './event-patterns/security-audit-event-pattern';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import { createCloudTrailMetrics } from './monitoring/cloudtrail-metrics';
import { createIamMetrics } from './monitoring/iam-metrics';
import { createSecurityAuditDashboard } from './monitoring/security-audit-dashboard';
import { AWS_ACCOUNTS } from './config/accounts';






export class SecurityStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props?: cdk.StackProps) {
        super(scope, id, props);
       
        const auditBucket  = new s3.Bucket(this, 'AuditBucket', {
            bucketName: 'cloudtrail-audit-631749621147-euw1-v2',
            blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
            encryption: s3.BucketEncryption.S3_MANAGED,
            enforceSSL: true,
            versioned: true,
            objectLockEnabled: true,
            objectLockDefaultRetention:
                s3.ObjectLockRetention.compliance(Duration.days(90)),
        });

        const auditBucketPolicy = createAuditLogRolePolicies(auditBucket);

        auditBucket.addToResourcePolicy(auditBucketPolicy.s3AclPolicy)
        auditBucket.addToResourcePolicy(auditBucketPolicy.s3AddLogsPolicy);

        const centralSecurityEventBus = new events.EventBus(this, 'CentralSecurityEventBus', {
            eventBusName: 'central-security-event-bus-v2',
        });
        
        const policyStatement = createEventBusPolicy(
            centralSecurityEventBus.eventBusArn
        );

        centralSecurityEventBus.addToResourcePolicy(policyStatement);

        // Allow Workload account to publish events to Security default event bus
        new events.CfnEventBusPolicy(this, 'AllowWorkloadAccountToDefaultBus', {
            eventBusName: 'default',
            statementId: 'AllowWorkloadAccountPutEvents',
            statement: {
                Effect: 'Allow',
                Principal: {
                    AWS: AWS_ACCOUNTS.WORKLOAD,
                },
                Action: 'events:PutEvents',
                Resource: `arn:aws:events:eu-west-1:${AWS_ACCOUNTS.SECURITY}:event-bus/default`,
            },
        });

        // EventBridge Rules
        const cloudTrailMonitoringRule  = new events.Rule(
            this,
            'CloudTrailMonitoringRule',
            {
                eventBus: centralSecurityEventBus,
                eventPattern: cloudTrailMonitoringEventPattern,
            }
        );

        const iamMonitoringRule = new events.Rule(
            this,
            'IamMonitoringRule',
            {
                eventBus: centralSecurityEventBus,
                eventPattern: iamMonitoringEventPattern, 
            }
        );

        // Security default event bus
        const securityDefaultEventBus = events.EventBus.fromEventBusName(
            this,
            'SecurityDefaultEventBus',
            'default'
        );

        // Receive IAM events forwarded from the Workload account
        const workloadGlobalIamMonitoringRule = new events.Rule(
            this,
            'WorkloadGlobalIamMonitoringRule',
            {
                eventBus: securityDefaultEventBus,
                description: 'Receive global IAM events from the Workload account.',
                eventPattern: {
                    ...iamMonitoringEventPattern,
                    account: [AWS_ACCOUNTS.WORKLOAD],
                },
            }
        );

        // CloudWatch Log Groups
        const cloudTrailMonitoringLogGroup = new logs.LogGroup(
            this,
            'CloudTrailMonitoringLogGroup',
            {
                logGroupName: '/security/v2/cloudtrail',
                retention: logs.RetentionDays.ONE_MONTH,
            }
        );

        const iamMonitoringLogGroup = new logs.LogGroup(
            this,
            'IamMonitoringLogGroup',
            {
                logGroupName: '/security/v2/iam',
                retention: logs.RetentionDays.ONE_MONTH,
            }
        );

        // EventBridge targets
        cloudTrailMonitoringRule.addTarget(
            new targets.CloudWatchLogGroup(cloudTrailMonitoringLogGroup)
        );

        iamMonitoringRule.addTarget(
            new targets.CloudWatchLogGroup(iamMonitoringLogGroup)
        );

        workloadGlobalIamMonitoringRule.addTarget(
            new targets.CloudWatchLogGroup(iamMonitoringLogGroup)
        );

        const cloudTrailMetrics = createCloudTrailMetrics(
            this,
            cloudTrailMonitoringLogGroup
        );

        const iamMetrics = createIamMetrics(
            this,
            iamMonitoringLogGroup
        );

        // Security Audit Dashboard

        createSecurityAuditDashboard(
            this,
            cloudTrailMetrics,
            iamMetrics
        );

    }

}    

