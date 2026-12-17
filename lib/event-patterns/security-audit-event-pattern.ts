export const securityAuditEventPattern = {
    "detail-type": ["AWS API Call via CloudTrail"],
    "$or": [
        {
            source: ["aws.cloudtrail"],
            detail: {
                eventSource: ["cloudtrail.amazonaws.com"],
                eventName: [
                    "StopLogging",
                    "DeleteTrail",
                    "UpdateTrail",
                ],
            },
        },
        {
            source: ["aws.iam"],
            detail: {
                eventSource: ["iam.amazonaws.com"],
                eventName: [
                    "CreatePolicy",
                    "AttachRolePolicy",
                    "PutRolePolicy",
                ],
            },
        },
    ],
};

export const cloudTrailMonitoringEventPattern = {
    "detail-type": ["AWS API Call via CloudTrail"],
    source: ["aws.cloudtrail"],
    detail: {
        eventSource: ["cloudtrail.amazonaws.com"],
        eventName: [
            "StopLogging",
            "DeleteTrail",
            "UpdateTrail",
        ],
    },
};

export const iamMonitoringEventPattern = {
    "detail-type": ["AWS API Call via CloudTrail"],
    source: ["aws.iam"],
    detail: {
        eventSource: ["iam.amazonaws.com"],
        eventName: [
            "CreatePolicy",
            "AttachRolePolicy",
            "PutRolePolicy",
        ],
    },
};