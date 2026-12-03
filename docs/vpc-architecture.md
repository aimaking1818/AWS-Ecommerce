# VPC and routing

CloudCommerce uses a `10.0.0.0/16` VPC in Mumbai. Terraform discovers available standard AZs in the selected account and sorts their names before choosing two. Keep the chosen AZ mapping under review if AWS returns a different set later, because changing a subnet's AZ requires replacing the subnet.

```mermaid
flowchart TB
  Net["Internet / future CloudFront"] --> IGW["Internet Gateway"]
  subgraph VPC["CloudCommerce VPC 10.0.0.0/16"]
    subgraph AZ1["First available AZ"]
      Pub1["Public 10.0.1.0/24<br/>Future ALB and optional NAT"]
      App1["Private app 10.0.11.0/24"]
      Db1["Private database 10.0.21.0/24"]
    end
    subgraph AZ2["Second available AZ"]
      Pub2["Public 10.0.2.0/24<br/>Future ALB"]
      App2["Private app 10.0.12.0/24"]
      Db2["Private database 10.0.22.0/24"]
    end
    Pub1 --> App1
    Pub2 --> App2
    App1 --> Db1
    App2 --> Db2
  end
  IGW --- Pub1
  IGW --- Pub2
```

```mermaid
flowchart LR
  Pub["Both public subnets"] --> PubRT["One public route table"]
  PubRT -->|"0.0.0.0/0"| IGW["Internet Gateway"]
  App["Both private app subnets"] --> AppRT["One route table per app subnet"]
  AppRT -->|"Regional S3 prefix list"| Endpoint["S3 gateway endpoint"]
  AppRT -.->|"Optional 0.0.0.0/0"| NAT["Zonal NAT in public-1 with one Elastic IP"]
  NAT --> PubRT
  DB["Both private DB subnets"] --> DBRT["Shared DB route table<br/>VPC-local only"]
```

AWS adds the VPC local route to each table. The public table's IGW route and its association make the two public subnets public. Every subnet disables automatic IPv4 assignment. Future public-facing AWS services will choose their own addressing explicitly. The private database tier needs only VPC-local paths because its callers are in the VPC.

The optional NAT Gateway gives private IPv4 clients outbound connectivity to services without private endpoints, including AWS control plane APIs and package repositories. It initiates outbound translation using its Elastic IP. An Internet Gateway connects the VPC edge to the internet and does not by itself provide a private instance with a routable source address. With development NAT in the first AZ, the second AZ pays applicable cross-AZ charges and depends on the first AZ's egress. Per-AZ NAT would isolate these paths at additional cost. The S3 gateway endpoint attaches to the app route tables and takes precedence for regional S3 traffic. S3 IAM and bucket policies still govern access.

```mermaid
flowchart LR
  CF["Future CloudFront origin-facing traffic"] -.->|"Later HTTPS ingress and origin verification"| ALB["ALB security group"]
  ALB -->|"TCP 3000, group reference"| API["App security group"]
  API -->|"TCP 5432, group reference"| DB["Database security group"]
  Lambda["Lambda security group"] -->|"TCP 5432, group reference"| DB
  API -->|"TCP 443 via configured routes"| AWS["AWS HTTPS endpoints"]
  Lambda -->|"TCP 443 via configured routes"| AWS
```

Security groups are stateful controls attached to network interfaces. The rules allow reply traffic for established connections. Network ACLs act at subnet boundaries and are stateless, so custom ACLs would need explicit return paths. Batch 2 uses the default network ACL and has no ALB inbound rule. The future CloudFront-facing ALB will need HTTPS, restricted ingress from the CloudFront origin-facing managed prefix list, and an origin verification rule.

For private API failures, check route-table associations, the expected route destination, the emitting and receiving security groups, and the instance's DNS. For S3 failures, also check the gateway endpoint association, regional endpoint, bucket policy, and caller IAM policy. Account-backed connectivity requires the Phase 7 application host.
