
import * as cdk from 'aws-cdk-lib/core';
import { Construct } from 'constructs';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as events from 'aws-cdk-lib/aws-events';
import { createEventBridgeForwardingPolicy } from './policies/eventbridge-bus-policy';

import { AWS_ACCOUNTS, AWS_REGION } from './config/accounts';
import { iamMonitoringEventPattern } from './event-patterns/security-audit-event-pattern';

export class WorkloadGlobalEventsStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props?: cdk.StackProps) {
        super(scope, id, props);

        const securityDefaultEventBusArn =
            `arn:aws:events:${AWS_REGION.eu_west_1}:${AWS_ACCOUNTS.SECURITY}:event-bus/default`;

        const eventBridgeForwardingRole = new iam.Role(
            this,
            'EventBridgeIamGlobalForwardingRole',
            {
                roleName: 'EventBridgeIamGlobalForwardingRole',
                assumedBy: new iam.ServicePrincipal('events.amazonaws.com'),
            }
        );

        const forwardingRole = createEventBridgeForwardingPolicy(
            securityDefaultEventBusArn
        );

        eventBridgeForwardingRole.addToPolicy(forwardingRole);

        new events.CfnRule(this, 'GlobalIamMonitoringRule', {
            description: 'Forward global IAM security events to the Security account.',
            eventBusName: 'default',
            eventPattern: {
                ...iamMonitoringEventPattern,
                account: [AWS_ACCOUNTS.WORKLOAD],
            },
            state: 'ENABLED',
            targets: [
                {
                    id: 'SecurityDefaultEventBusTarget',
                    arn: securityDefaultEventBusArn,
                    roleArn: eventBridgeForwardingRole.roleArn,
                },
            ],
        });
    }
}
