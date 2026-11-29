# SecurityAuditRole — Troubleshooting and Access Validation

## 1. Overview

This document records the troubleshooting and validation of the cross-account Security Audit architecture.

The objective is to verify that a Security Administrator in the Security account can assume a dedicated IAM role in the Workload account and inspect selected AWS security configurations without having permissions to modify infrastructure.

### Architecture

| Component | Account |
|---|---|
| Management | `362403300269` |
| Security | `631749621147` |
| Workload | `494166748570` |

Cross-account access flow:

1. The `security_admin` user signs in through AWS IAM Identity Center.
2. The user selects the `SecurityAuditAccess1` permission set in the Security account.
3. The permission set authorizes `sts:AssumeRole` on the Workload account's `SecurityAuditRole`.
4. The `SecurityAuditRole` provides scoped read-only permissions for security auditing.

Region: `eu-west-1`

---

## 2. Troubleshooting — IAM Role Name Mismatch

### 2.1 Initial problem

After deploying the CDK stacks, the Identity Center permission set was successfully created and assigned.

However, when attempting to switch roles from the AWS Console, the operation failed with:

`Invalid information in one or more fields.`

The Switch Role configuration was:

| Field | Value |
|---|---|
| Account ID | `494166748570` |
| Role name | `SecurityAuditRole` |
| Display name | `CrossAccountAudit` |

The role could not be found under the expected IAM name.

### 2.2 Investigation

We used the WorkloadAdmin profile to inspect the role:

```bash
aws iam get-role \
  --role-name SecurityAuditRole \
  --profile WorkloadAdmin-494166748570
```

AWS returned:

```text
NoSuchEntity
```

We then inspected the CloudFormation stack resources:

```bash
aws cloudformation list-stack-resources \
  --stack-name WorkloadStack \
  --profile WorkloadAdmin-494166748570
```

The result showed that CDK had generated the following physical IAM role name:

```text
WorkloadStack-SecurityAuditRole40494552-VOlAQoKFhGvS
```

The important distinction was that the CDK construct ID `SecurityAuditRole` did not automatically become the physical IAM role name.

### 2.3 Root cause

The IdentityCenterStack permission set was configured to authorize this ARN:

```text
arn:aws:iam::494166748570:role/SecurityAuditRole
```

However, the actual IAM role created by CDK had a generated physical name.

Consequently, the ARN referenced by the Identity Center inline policy did not match the actual role ARN.

This caused the cross-account role-switching operation to fail.

### 2.4 Solution

We explicitly configured the physical IAM role name in `WorkloadStack`:

```typescript
const securityAuditRole = new iam.Role(this, 'SecurityAuditRole', {
    roleName: 'SecurityAuditRole',
    assumedBy: new iam.ArnPrincipal(
        `arn:aws:iam::${AWS_ACCOUNTS.SECURITY}:role/aws-reserved/sso.amazonaws.com/${AWS_REGION}/AWSReservedSSO_SecurityAuditAccess1_e3eb392ce853a23b`
    ),
});
```

This ensured that the physical role name matched the ARN configured in the Identity Center permission set.

We then redeployed `WorkloadStack`.

### 2.5 Verification

The IAM role was successfully retrieved and its trust policy inspected.

Final role ARN:

```text
arn:aws:iam::494166748570:role/SecurityAuditRole
```

The trust policy correctly identified the generated Identity Center role:

```text
arn:aws:iam::631749621147:role/aws-reserved/sso.amazonaws.com/eu-west-1/AWSReservedSSO_SecurityAuditAccess1_e3eb392ce853a23b
```

The user subsequently switched successfully into the Workload account.

The AWS Console displayed the assumed role as:

```text
CrossAccountAudit
```

**Result:** Cross-account role assumption successfully validated.

---

## 3. S3 Permission Tests

The S3 audit permissions were tested through the AWS Console using `CrossAccountAudit`.

### 3.1 Bucket discovery

Initially, the S3 dashboard could not display the bucket list.

We identified that the role needed:

```text
s3:ListAllMyBuckets
```

We added this permission with resource `*`.

After deployment, the bucket list became accessible.

Buckets displayed included:

- `cdk-hnb659fds-assets-494166748570-eu-west-1`
- `workloadstack-crossaccountbucket9a289702-yacpi2qb0ygc`

### 3.2 Bucket configuration inspection

The following operations were successfully tested:

| Audit operation | Permission | Result |
|---|---|---|
| Discover buckets | `s3:ListAllMyBuckets` | Passed |
| Inspect encryption | `s3:GetEncryptionConfiguration` | Passed |
| Inspect Block Public Access | `s3:GetBucketPublicAccessBlock` | Passed |
| Inspect versioning | `s3:GetBucketVersioning` | Passed |
| Inspect bucket policy | `s3:GetBucketPolicy` | Passed |
| Inspect bucket location | `s3:GetBucketLocation` | Passed |

### 3.3 Security observations

The bucket configuration showed:

- Default encryption: SSE-S3.
- Versioning: Enabled.
- S3 Block Public Access: All four settings enabled.
- HTTPS enforcement: The bucket policy denies requests when `aws:SecureTransport` is false.

### 3.4 Intentionally restricted operations

The following permissions were deliberately excluded:

| Permission | Reason |
|---|---|
| `s3:ListBucket` | Object listing is outside the current audit scope. |
| `s3:GetObject` | Reading object contents is not required. |
| `s3:GetBucketAcl` | ACL inspection is not part of the current audit scope. |

The S3 object listing and ACL inspection attempts resulted in AccessDenied, as expected.

---

## 4. IAM Permission Tests

### 4.1 Role discovery and inspection

The following operations were successfully tested:

| Audit operation | Permission | Result |
|---|---|---|
| List IAM roles | `iam:ListRoles` | Passed |
| Inspect role details | `iam:GetRole` | Passed |
| Retrieve a named inline role policy | `iam:GetRolePolicy` | Permission configured; console discovery not fully validated |

The IAM Roles page successfully displayed existing roles, including:

- `SecurityAuditRole`
- `WorkloadRole`
- AWS Identity Center roles
- Other AWS service roles

The `SecurityAuditRole` details and trust relationship were successfully inspected.

### 4.2 Intentionally restricted operations

The following permissions were not added:

- `iam:ListPolicies`
- `iam:ListRolePolicies`
- `access-analyzer:ListPolicyGenerations`
- `iam:GetAccountSummary`
- `iam:ListAccountAliases`

These permissions were not considered necessary for the current portfolio audit scope.

The AWS Console displayed AccessDenied messages for some dashboard and policy-discovery features. These limitations were accepted rather than expanding the role's permissions unnecessarily.

---

## 5. EC2 Permission Tests

No EC2 instances or additional networking resources had been created in the Workload account.

Therefore, some successful tests returned empty lists.

| Audit operation | Permission | Result |
|---|---|---|
| List EC2 instances | `ec2:DescribeInstances` | Passed — empty list |
| List Security Groups | `ec2:DescribeSecurityGroups` | Passed |
| Inspect Security Group rules | `ec2:DescribeSecurityGroupRules` | Passed |
| List Network Interfaces | `ec2:DescribeNetworkInterfaces` | Passed — empty list |

### 5.1 Security Group inspection

The default Security Group was successfully inspected:

```text
sg-08e6b963dd57cd47a
```

VPC:

```text
vpc-08f70bc25aae65eff
```

The inbound and outbound rules were both accessible.

The inbound rule showed:

- Type: All traffic
- Protocol: All
- Ports: All
- Source: Same Security Group

This is the default Security Group behavior in AWS.

The additional `ec2:DescribeSecurityGroupRules` permission was necessary because the AWS Console uses it to retrieve detailed Security Group rule information.

---

## 6. VPC Permission Tests

The Workload account contained one default VPC and three default subnets.

### 6.1 VPC discovery

| Audit operation | Permission | Result |
|---|---|---|
| List VPCs | `ec2:DescribeVpcs` | Passed |
| List subnets | `ec2:DescribeSubnets` | Passed |
| List route tables | `ec2:DescribeRouteTables` | Passed |
| Inspect Network ACLs | `ec2:DescribeNetworkAcls` | Passed |
| Inspect Internet Gateways | `ec2:DescribeInternetGateways` | Passed |

### 6.2 VPC configuration

VPC:

```text
vpc-08f70bc25aae65eff
```

IPv4 CIDR:

```text
172.31.0.0/16
```

Three default subnets were discovered:

| Subnet ID | Availability Zone | IPv4 CIDR |
|---|---|---|
| `subnet-0ceb64db0227fe495` | eu-west-1b | `172.31.32.0/20` |
| `subnet-070d5c9709c1f9a21` | eu-west-1c | `172.31.0.0/20` |
| `subnet-0adf129b48970e6a7` | eu-west-1a | `172.31.16.0/20` |

All three subnets were public and associated with the main route table and default Network ACL.

### 6.3 Route table inspection

Route table:

```text
rtb-07d817bb0d300e790
```

The following routes were inspected:

| Destination | Target | Status |
|---|---|---|
| `0.0.0.0/0` | Internet Gateway | Active |
| `172.31.0.0/16` | local | Active |

The default route points to:

```text
igw-0a92d238170fb995f
```

This confirms that the default VPC has an active Internet Gateway route.

### 6.4 Network ACL inspection

Network ACL:

```text
acl-03c7bcc66337a90f5
```

It is the default Network ACL and is associated with all three subnets.

Inbound rules were inspected:

| Rule | Traffic | Source | Action |
|---|---|---|---|
| 100 | All traffic | `0.0.0.0/0` | Allow |
| * | All traffic | `0.0.0.0/0` | Deny |

Outbound rules were also successfully inspected.

The default Network ACL allows all inbound and outbound traffic through its numbered allow rules, with the final `*` rule denying unmatched traffic.

### 6.5 Internet Gateway inspection

The Internet Gateway was successfully discovered through the French AWS Console navigation:

**VPC → Connectivité → Passerelles Internet**

The Internet Gateway was confirmed as accessible.

---

## 7. Overall Validation Summary

The following permissions and access paths were successfully tested through the AWS Console:

| Area | Validation | Result |
|---|---|---|
| Cross-account access | AssumeRole | Passed |
| S3 | Bucket discovery and configuration | Passed |
| IAM | List roles and inspect role details | Passed |
| EC2 | Describe instances | Passed |
| EC2 | Inspect Security Groups and rules | Passed |
| EC2 | Describe Network Interfaces | Passed |
| VPC | Describe VPCs | Passed |
| VPC | Describe subnets | Passed |
| VPC | Describe route tables | Passed |
| VPC | Describe Network ACLs | Passed |
| VPC | Describe Internet Gateways | Passed |

### Important scope limitations

The role intentionally does not provide:

- S3 object listing or object reading.
- S3 ACL inspection.
- IAM managed-policy discovery.
- IAM inline-policy discovery through the console.
- Infrastructure modification permissions.
- Access to unrelated services such as CloudShell, AWS Health, or Cost Explorer.

AccessDenied messages for these operations are expected and do not indicate that the tested audit permissions are broken.

---

## 8. Conclusion

The cross-account Security Audit architecture has been successfully deployed and validated for the current S3, IAM, EC2, and VPC audit scope.

The main deployment issue was caused by a mismatch between the CDK-generated physical IAM role name and the role ARN referenced by the Identity Center permission set.

Explicitly configuring the physical IAM role name resolved the issue.

The subsequent console tests confirmed that the Security Administrator can inspect the selected infrastructure configurations while maintaining a deliberately restricted permission scope.

**Validation status:** Read-only discovery and inspection tests completed. Infrastructure modification-denial tests have not yet been performed.