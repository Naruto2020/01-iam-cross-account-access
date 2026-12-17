import { Construct } from 'constructs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';

export function createIamMetrics(
    scope: Construct,
    logGroup: logs.ILogGroup,
): cloudwatch.IMetric[] {

    new logs.MetricFilter(scope, 'CreatePolicyMetricFilter', {
        logGroup,
        filterPattern: logs.FilterPattern.literal(
            '{ $.detail.eventName = "CreatePolicy" }'
        ),
        metricNamespace: 'SecurityAudit/IAM',
        metricName: 'CreatePolicyCount',
        metricValue: '1',
    });

    new logs.MetricFilter(scope, 'AttachRolePolicyMetricFilter', {
        logGroup,
        filterPattern: logs.FilterPattern.literal(
            '{ $.detail.eventName = "AttachRolePolicy" }'
        ),
        metricNamespace: 'SecurityAudit/IAM',
        metricName: 'AttachRolePolicyCount',
        metricValue: '1',
    });

    new logs.MetricFilter(scope, 'PutRolePolicyMetricFilter', {
        logGroup,
        filterPattern: logs.FilterPattern.literal(
            '{ $.detail.eventName = "PutRolePolicy" }'
        ),
        metricNamespace: 'SecurityAudit/IAM',
        metricName: 'PutRolePolicyCount',
        metricValue: '1',
    });

    return [
        new cloudwatch.Metric({
            namespace: 'SecurityAudit/IAM',
            metricName: 'CreatePolicyCount',
            statistic: 'Sum',
        }),
        new cloudwatch.Metric({
            namespace: 'SecurityAudit/IAM',
            metricName: 'AttachRolePolicyCount',
            statistic: 'Sum',
        }),
        new cloudwatch.Metric({
            namespace: 'SecurityAudit/IAM',
            metricName: 'PutRolePolicyCount',
            statistic: 'Sum',
        }),
    ];
}
