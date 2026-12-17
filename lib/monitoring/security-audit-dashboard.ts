import { Construct } from 'constructs';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';

export function createSecurityAuditDashboard(
    scope: Construct,
    cloudTrailMetrics: cloudwatch.IMetric[],
    iamMetrics: cloudwatch.IMetric[],
): cloudwatch.Dashboard {

    const dashboard = new cloudwatch.Dashboard(
        scope,
        'SecurityAuditDashboard',
        {
            dashboardName: 'security-audit-dashboard',
        }
    );

    dashboard.addWidgets(
        new cloudwatch.GraphWidget({
            title: 'CloudTrail Configuration Changes',
            width: 12,
            height: 6,
            left: cloudTrailMetrics,
        })
    );

    dashboard.addWidgets(
        new cloudwatch.GraphWidget({
            title: 'IAM Policy Changes',
            width: 12,
            height: 6,
            left: iamMetrics,
        })
    );

    return dashboard;
}
