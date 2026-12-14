# IT Helpdesk MERN starter

## Deployment (Ubuntu with Docker Engine and Compose v2 installed)
1. Extract this archive and enter the helpdesk directory.
2. `cp .env.example .env` and edit `.env` with `nano .env`. Generate a JWT secret using `openssl rand -hex 32`. Set a unique admin email and password (12+ characters). Configure SMTP credentials if email is needed.
3. `docker compose up -d --build`
4. `docker compose ps` and `docker compose logs -f api` to inspect startup.
5. For remote testing from your computer, use `ssh -L 8080:127.0.0.1:8080 user@server` and open http://localhost:8080. For local installation open that URL directly.
6. Sign in as the configured admin. Create departments, then engineer and employee accounts. Sign in as an employee and create a ticket. Sign in as the assigned engineer and respond, upload a file, and resolve. Employee can close or reopen. Admin can reassign, change future SLA targets and export reports.
7. For public access configure host Nginx with a domain pointing to the server and proxy_pass http://127.0.0.1:8080; set client_max_body_size 11m; obtain HTTPS using Certbot. Do not expose MongoDB or the API directly.

## Collections
Users: name, email (unique), password hash, role, department reference, active.
Departments: name (unique).
Tickets: number (unique), subject, description, category, priority, status, department/requester/assignee references, responseDue, resolutionDue, firstResponse, resolvedAt, breachNotified, embedded comments and attachment metadata.
Policies: priority (unique), response and resolution minutes.
Audits: actor, action, ticket number, timestamps.
All collections have timestamps. Attachment bytes reside in the uploads volume.

## Limitations and production checklist
This is an untested integration starter, not a production-certified release. Backend syntax checked only; install/build and end-to-end tests are required. Uses plain CSS, not Tailwind. MongoDB is isolated on the Compose network but does not yet require database credentials; enable database authentication before production. Add TLS, password reset/change, MFA or SSO, malware scanning and content validation, attachment quotas, pagination, automated tests, and dependency lockfiles/security scans. SMTP sends best-effort messages, no durable retry queue. SLA uses elapsed time, one breach notification per ticket, and original deadlines on reopen. Least-load assignment is best effort under concurrent requests. Admin reports are basic counts and CSV, not a full analytics suite. Audit coverage is ticket events only. Back up both MongoDB and uploads volumes; test restore. Do not use docker compose down -v unless intentionally deleting data. Initial admin environment values only seed a missing account, not reset an existing password.
