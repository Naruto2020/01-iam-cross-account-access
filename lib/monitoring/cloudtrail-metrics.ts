import { Construct } from 'constructs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';

export function createCloudTrailMetrics(
    scope: Construct,
    logGroup: logs.ILogGroup,
): cloudwatch.IMetric[] {

    new logs.MetricFilter(scope, 'StopLoggingMetricFilter', {
        logGroup,
        filterPattern: logs.FilterPattern.literal(
            '{ $.detail.eventName = "StopLogging" }'
        ),
        metricNamespace: 'SecurityAudit/CloudTrail',
        metricName: 'StopLoggingCount',
        metricValue: '1',
    });

    new logs.MetricFilter(scope, 'DeleteTrailMetricFilter', {
        logGroup,
        filterPattern: logs.FilterPattern.literal(
            '{ $.detail.eventName = "DeleteTrail" }'
        ),
        metricNamespace: 'SecurityAudit/CloudTrail',
        metricName: 'DeleteTrailCount',
        metricValue: '1',
    });

    new logs.MetricFilter(scope, 'UpdateTrailMetricFilter', {
        logGroup,
        filterPattern: logs.FilterPattern.literal(
            '{ $.detail.eventName = "UpdateTrail" }'
        ),
        metricNamespace: 'SecurityAudit/CloudTrail',
        metricName: 'UpdateTrailCount',
        metricValue: '1',
    });

    return [
        new cloudwatch.Metric({
            namespace: 'SecurityAudit/CloudTrail',
            metricName: 'StopLoggingCount',
            statistic: 'Sum',
        }),
        new cloudwatch.Metric({
            namespace: 'SecurityAudit/CloudTrail',
            metricName: 'DeleteTrailCount',
            statistic: 'Sum',
        }),
        new cloudwatch.Metric({
            namespace: 'SecurityAudit/CloudTrail',
            metricName: 'UpdateTrailCount',
            statistic: 'Sum',
        }),
    ];
}
