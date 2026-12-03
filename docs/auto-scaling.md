# Auto Scaling

The ASG distributes private instances over two application subnets and attaches them to the ALB target group. Development starts at minimum 1, desired 1, maximum 2. Change to 2/2/3 only after approving additional capacity. Desired capacity is initialized by Terraform and subsequently owned by the ASG. Adjust it through Auto Scaling or adjust the minimum if existing capacity must increase.

The 60% average CPU target tracks load and ELB checks replace unhealthy instances after the 420-second bootstrap grace period. Versioned launch templates start the approved image and support a rolling refresh with 100% minimum and 200% maximum healthy percentage. Account quotas and max capacity must allow refresh surge. Liveness permits an instance to join the target group. Verify readiness and functional traffic before turning on CloudFront or checkout. A single instance, single NAT gateway and single-AZ RDS instance each remain availability constraints.

To investigate, inspect ASG activities, EC2 console output, SSM registration, ALB target health, and container logs. If a release fails, retain the previous artifact and restore the reviewed launch-template version or prior release inputs. Confirm schema compatibility before switching versions.
