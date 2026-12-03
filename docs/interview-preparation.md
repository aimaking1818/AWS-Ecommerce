# CloudCommerce interview questions

1. **What is the difference between the image and a container?** The backend image holds runtime files, Node, and production dependencies. The API and worker containers are separate running instances of that image with different commands.
2. **Why use a multi-stage frontend build?** Vite compiles with Node and npm in the build stage. The final Nginx stage serves only generated static files and its own configuration.
3. **How does Compose decide when the API can start?** PostgreSQL must pass its health check and the one-time migration job must exit successfully before the API and worker start.
4. **Why does the worker reuse the backend image?** Both processes use the same pg driver, logging, configuration, and database code. The Compose command selects the worker entry point.
5. **Where does a running Compose store keep order data?** PostgreSQL stores it in a named volume, mounted at the container's data directory. A normal restart keeps the same data.
6. **How would you stop the project while preserving data?** Use `docker compose down`. The volumes option would delete the named database volume.
7. **How does Nginx handle a React deep link?** It falls back to `index.html` for frontend paths. The API location forwards the backend's JSON response and original status.
8. **What is reachable from the Docker host?** The Compose file publishes only Nginx to a loopback port. PostgreSQL and the worker communicate over the internal network.
9. **What does an API health check tell you?** `/health` confirms the API process can respond. `/ready` also confirms the database connection and expected schema are available.
10. **How did you verify durability?** Stopped the worker, submitted checkout through Nginx, restarted PostgreSQL, then started the worker and confirmed the same order with one stock deduction.
11. **Why is the VPC CIDR a /16?** It provides an address space in which Terraform derives six /24 subnets with clear tier separation.
12. **Why place subnets across two AZs?** Future ALB and application resources can use both AZs. The database subnet group provides placement options, even with a single running database instance.
13. **What makes the public subnets public?** Their route table has a default IPv4 route to the attached Internet Gateway. The route table association links the path to each subnet.
14. **Why disable public IP assignment on all subnets?** Future resources must explicitly select how they receive public addresses. Private API and database resources stay on private addresses.
15. **What does a NAT Gateway do here?** One optional public zonal NAT would translate outbound IPv4 traffic from private application subnets using its Elastic IP.
16. **How does an Internet Gateway differ from NAT?** The IGW attaches the VPC to the public internet. The NAT Gateway gives private clients a source address for outbound internet traffic.
17. **What fails if the single NAT AZ is unreachable?** Application clients in both AZs can lose NAT egress. VPC-local PostgreSQL and the S3 gateway route are separate paths.
18. **Why is there no default route in the database subnets?** Database clients are inside the VPC. The VPC-local route suffices for TCP 5432.
19. **What does the S3 gateway endpoint save?** It installs a regional S3 prefix route in the application tables. Artifact downloads can avoid NAT traffic, subject to IAM and bucket policies.
20. **How do security groups and network ACLs differ?** Security groups are stateful and attach to resource interfaces. ACLs apply at the subnet boundary and must allow return traffic explicitly if customized.
21. **How would an ALB reach the API?** Port 3000 on the app security group accepts the ALB security group as its source. Later phases add the origin-facing rule and ALB.
22. **How would you diagnose future database timeouts?** Verify RDS status, DNS and TLS from an authorized private client, and the app-to-DB security group rule. Check login credentials only once transport works.
23. **What is the purpose of an RDS subnet group?** It gives RDS eligible private DB subnets across two AZs. A Single-AZ instance uses one placement.
24. **How does Multi-AZ change the RDS design?** It adds standby capacity and managed failover, with extra instance and storage charges. The development design uses one primary.
25. **Why use a separate migration role?** The migrator owns and updates schema objects. The runtime can perform application operations while being denied schema creation.
26. **Why create three S3 buckets?** The frontend, product images, and release archive have different consumers, policies, and lifecycle needs. The EC2 role reads only release objects.
27. **How are the S3 buckets kept private?** The plan enforces Block Public Access, bucket-owner ownership, encryption, versioning, and TLS-only requests. CloudFront access will be granted through OAC later.
28. **What is an IAM role versus a policy?** A role can be assumed by a trusted service. Its policies authorize actions. The EC2 instance profile exposes the trusted EC2 role to the future host.
29. **Who can read the master database secret?** An approved bootstrap operator can be granted access. CloudCommerce runtime roles read the restricted app secret and, for EC2, the JWT signing secret.
30. **Why are actual secret values initialized outside Terraform?** A value managed by Terraform may appear in state and saved plans. Secret containers can be created with metadata and values written separately through an authorized operation.
31. **What does Terraform state store?** It maps configuration addresses to real resource identities and tracks attributes Terraform needs. Protect it locally even when outputs contain metadata only.
32. **How are a Terraform plan and apply different?** The plan computes changes for review. Applying an approved saved plan sends mutation requests. Offline mock plans cannot validate IAM rights or current AWS state.
33. **How do you prevent using the wrong AWS account?** Verify STS identity, set the expected account ID, and use the provider's allowed account guard for the named profile.
34. **What costs should you check first?** NAT and its Elastic IP can cost more than the small RDS instance. Then check RDS compute, storage, backups, Secrets Manager, and retained S3 versions.
35. **What did Batch 2 verification actually cover?** CloudCommerce was exercised in Docker with real local PostgreSQL. Terraform plan tests used a simulated AWS provider, so private AWS connectivity and resource verification require the later approved deployment.
