# BMOS System Architecture

## Runtime status

The supported local retail runtime is the React/TypeScript frontend and the Laravel 12 API in `php-api/`. Root `npm run dev` starts both, and root `npm run build` runs Laravel tests followed by the frontend TypeScript and Vite build. The separate `backend/` Express/Prisma application is retained source, not a service started by those root commands. Node-specific camera, `/api/v1`, and Docker Compose notes later in this document are not verified deployment instructions for the active Laravel API; no production Compose file is present in this repository.

## Overview

This document describes the active retail runtime and identifies retained legacy design material so implementation and deployment decisions are not based on stale assumptions.

## System Layers

### 1. Presentation Layer (Frontend)
- **Technology**: React 18 + TypeScript + Vite
- **Responsibility**: User interface, user interactions, state management
- **Communication**: REST API calls to backend

### 2. Application Layer (Backend)
- **Technology**: PHP 8.2+ + Laravel 12 (`php-api/`)
- **Responsibility**: Retail business logic, validation, authorization, data processing
- **Communication**: JSON REST API under `/api`

### 3. Data Layer (Database)
- **Technology**: MySQL 8+ via Laravel Query Builder/PDO
- **Responsibility**: Data persistence, tenant scoping, and transactional retail workflows

`backend/prisma/schema.prisma` describes the retained Node/Prisma application. It is not the active Laravel migration source. Check Laravel migrations and the existing MySQL schema together before deploying schema changes.

## Architecture Patterns

### Backend Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        API ROUTES                           │
│                    (Laravel API Routes)                      │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                       MIDDLEWARE                            │
│  (Token auth, permission checks, request validation)        │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                    CONTROLLER                                │
│            (Retail API request handlers)                     │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                (Laravel Query Builder)                      │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                       DATABASE                              │
│                      (MySQL 8+)                             │
└─────────────────────────────────────────────────────────────┘
```

### Frontend Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         PAGES                               │
│              (Route Components, Page Layout)                │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                      COMPONENTS                             │
│        (Reusable UI Components, Forms, Tables)              │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                    STATE MANAGEMENT                         │
│                 (Zustand Global Store)                      │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                       SERVICES                              │
│              (API Calls, Data Fetching)                     │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                      BACKEND API                            │
└─────────────────────────────────────────────────────────────┘
```

## Data Flow

### Authentication Flow

```
1. User enters credentials
2. Frontend sends POST `/api/auth/login`
3. Laravel validates credentials
4. Laravel issues opaque access and refresh tokens and stores their hashes
5. Frontend stores tokens
6. Frontend includes token in Authorization header for protected routes
7. Laravel middleware validates the token and request permission
8. Laravel processes the request within the authenticated business/branch scope
9. Laravel returns a JSON response
```

### Business Operation Flow (Example: Create Sale)

```
1. User fills sale form
2. Frontend performs input checks
3. Frontend sends POST `/api/sales`
4. Laravel middleware authenticates the user and checks `sales.create`
5. The controller validates business and branch ownership
6. A database transaction locks and verifies products and branch stock
7. The transaction creates the sale and sale-item cost snapshots
8. It updates stock, records stock movements, and updates any customer receivable
9. Laravel commits the transaction and returns the sale
10. Frontend updates the UI
11. Frontend shows a success notification
```

## Database Design Principles

### Normalization
- Follow 3NF where appropriate
- Use foreign keys for relationships
- Maintain referential integrity

### Performance
- Index frequently queried columns
- Use composite indexes for multi-column queries
- Implement pagination for large datasets

### Audit Trail
- Soft delete for critical records
- Created/updated timestamps on all tables
- Audit log for sensitive operations

### Scalability
- Design for multi-tenancy (multi-business)
- Support horizontal scaling
- Use connection pooling

## Security Architecture

### Authentication
- Opaque bearer access and refresh tokens; token hashes are persisted
- Laravel password hashing
- Token expiration and refresh rotation

### Authorization
- Role-based access control (RBAC)
- Permission checking at route level
- Resource-level authorization

### Data Protection
- Laravel request validation
- SQL injection prevention through parameterized Laravel query builder calls
- React's escaped text rendering; avoid unsafe HTML injection
- CORS configuration
- Rate limiting for sensitive endpoints
- HTTPS in production

## API Design

### RESTful Principles
- Resource-based URLs
- HTTP verbs for actions (GET, POST, PUT, DELETE, PATCH)
- Proper status codes
- Consistent response format

### Response Format

**Success:**
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

**Error:**
```json
{
  "success": false,
  "message": "Error message",
  "errors": []
}
```

### Pagination
```json
{
  "success": true,
  "data": {
    "items": [],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 100,
      "totalPages": 5
    }
  }
}
```

## Performance Optimization

### Frontend
- Code splitting
- Lazy loading routes
- Memoization (useMemo, useCallback)
- Virtual scrolling for large lists
- Image optimization
- Caching API responses

### Backend
- Database query optimization
- Connection pooling
- Caching (Redis for future)
- Async operations
- Batch processing
- Query result pagination

## Scalability Considerations

### Horizontal Scaling
- Stateless backend (JWT tokens)
- Load balancer ready
- Database replication support

### Vertical Scaling
- Efficient queries
- Resource optimization
- Memory management

### Future Enhancements
- Microservices architecture
- Message queues
- Caching layer (Redis)
- CDN for static assets
- Background job processing

## Deployment Architecture

The active local/deployment target is the React/Vite frontend plus the Laravel API:

```
┌──────────────────────────────────────────────────────────┐
│                  Reverse proxy / IIS                     │
│                 Static frontend + HTTPS                  │
└───────────────┬──────────────────────┬───────────────────┘
                │                      │
     ┌──────────▼──────────┐  ┌────────▼────────────────┐
     │ Frontend            │  │ Laravel API            │
     │ React + Vite        │  │ php-api/               │
     │ HTTPS static site   │  │ PHP-FPM / IIS / artisan│
     └─────────────────────┘  └──────────┬─────────────┘
                                         │
                              ┌──────────▼──────────┐
                              │ MySQL 8+             │
                              └─────────────────────┘
```

Use `deploy/` scripts and `deploy/windows/iis/web.config` for Windows/IIS deployment configuration. Validate the database schema, environment variables, PHP extensions, and health check in a staging copy before production; a Compose production deployment for the active Laravel runtime is not defined in this repository.

## Error Handling Strategy

### Frontend
- Try-catch for async operations
- Error boundaries for React components
- User-friendly error messages
- Automatic retry for failed requests

### Backend
- Laravel request validation and typed JSON responses
- Laravel exception handling and framework logging
- Middleware authentication and permission checks
- Explicit database transaction and rollback paths for financial workflows

## Monitoring and Logging

### Application Logs
- Request logging
- Error logging
- Performance metrics
- Audit trail

### Database Logs
- Slow query log
- Error log
- Transaction log

### Security Logs
- Authentication attempts
- Authorization failures
- Suspicious activities

## Testing Strategy

### Frontend Testing
- Unit tests (Jest, React Testing Library)
- Integration tests
- E2E tests (Playwright/Cypress)

### Backend Testing
- Laravel PHPUnit feature and unit tests
- API request tests using the Laravel test framework
- Database migration and transaction regression tests
- Live MySQL and production deployment verification remain separate release gates

## Documentation

### Code Documentation
- JSDoc comments
- Type definitions
- README files

### API Documentation
- OpenAPI/Swagger specification
- Postman collections
- Example requests/responses

---

This architecture provides a solid foundation for building a scalable, maintainable, and secure business management system.

## BMOS Implementation and Operations

The sections below that describe Node/Prisma or `/api/v1` features are retained legacy
implementation notes. They are not evidence that the corresponding feature is active in
the Laravel API. Use `php-api/routes/api.php` and `php-api/app/Http/Controllers/Api/`
as the source of truth for the supported retail runtime.

### Application layers

- **Presentation:** React and TypeScript dashboard, including the business assistant and camera administration page.
- **Active business logic:** Laravel controllers and services in `php-api/`; POS stock and receivable updates, purchase receipt stock/cost updates, expense approval, and other retail workflows use database transactions.
- **Active API:** REST endpoints under `/api`, started from `php-api/` by the root scripts.
- **Active AI and analytics:** Rule-based product-risk analysis and a threshold-gated four-week sales trend. The assistant screen may exist before a Laravel business-record-grounded endpoint is implemented.
- **Retained legacy logic:** Express/Prisma source in `backend/` may contain broader workflows, including `/api/v1` camera, reporting, and assistant features.
- **Active data:** Existing MySQL tables accessed through Laravel Query Builder/PDO.
- **Security:** Opaque hashed bearer access/refresh tokens, Laravel permission middleware, business and branch scoping, validation, and audit records where implemented.

### Tenant boundaries and transactions

Every active Laravel request must preserve authenticated-business and assigned-branch boundaries. Financial and inventory operations that cross multiple records must be committed or rolled back in one database transaction. Legacy Node/Prisma camera and tenant behavior is not automatically inherited by Laravel; do not reuse those claims until its feature is migrated and tested.

### CCTV operation

The camera feature supports explicit registration, TCP reachability checks for the configured ONVIF and RTSP ports, continuous RTSP recording using FFmpeg, local segmented MP4 playback, and automatic retention cleanup. A reachable TCP port does not prove that ONVIF authentication or a usable RTSP video stream is working. There is no computer vision, face recognition, object detection, or automated CCTV-based business decision-making in this release.

Camera addresses must be literal RFC1918 IPv4 addresses. The BMOS API/recording worker must have an authorized route to the cameras on the business LAN. Do not publish camera ports to the internet or expose the recording volume publicly. Obtain any required notice, consent, and lawful basis before recording people. RTSP credentials are encrypted at rest with `CAMERA_CREDENTIALS_ENCRYPTION_KEY`; protect and back up this key separately. Key rotation is not automated: re-encrypt all stored camera credentials under the replacement key before retiring the old key. The FFmpeg process needs the stream URL to connect, so privileged host/container administrators may be able to inspect its process arguments.

The production Compose setup runs a dedicated `camera-worker` service and disables the worker inside the API process. Keep exactly one camera worker replica; do not scale this worker horizontally. API replicas may be scaled independently when a load balancer, database capacity, and shared uploads/recording storage are provisioned.

Defaults are 180 days of retention, 20 registered cameras per business, 20 concurrent recordings across the installation, and a 40,000,000,000,000-byte aggregate recording metadata limit. These are configuration defaults, not a physical disk quota. At 1 Mbps average bitrate, 20 cameras for 180 days consume about 38.9 TB before audio, bitrate spikes, filesystem overhead, or other businesses. Provision and monitor more storage than the estimate; filesystem capacity and this application-level limit are separate safeguards. The global recording cap can pause cameras across businesses when reached.

Camera endpoints:

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/api/v1/cameras` | `cameras.view` | List scoped cameras and non-secret status |
| POST | `/api/v1/cameras` | `cameras.manage` | Register a private-LAN camera |
| PUT / DELETE | `/api/v1/cameras/:id` | `cameras.manage` | Update or remove a camera |
| POST | `/api/v1/cameras/:id/health-check` | `cameras.manage` | Check explicitly configured TCP ports |
| PUT | `/api/v1/cameras/:id/recording` | `cameras.manage` | Enable or stop recording |
| GET | `/api/v1/cameras/:id/recordings` | `cameras.view` | List available local segments |
| GET | `/api/v1/cameras/:id/recordings/:recordingId/video` | `cameras.view` | Stream an authorized recording |

### Logging and performance monitoring

Application logs are newline-delimited JSON on standard output, including production HTTP access records and response timing. Collect container output in the deployment's centralized log platform, restrict access, and set retention appropriate to the business. The application exposes `/health` for process health; production monitoring should additionally alert on worker status, database readiness, disk capacity, backup age, and API error/latency rates. No hosted log aggregator, APM service, or external metrics backend is provisioned by this repository.

### Backups and disaster recovery

Production Compose runs an encrypted MySQL logical backup once per day and retains 35 days by default. Backups are written to the `database_backups` volume using AES-256-CBC with PBKDF2 and an HMAC-SHA-256 integrity check; set a unique high-entropy `BACKUP_ENCRYPTION_KEY` and store it outside the database host. Test restoration regularly using the matching key. Stop the API and worker, then run `docker compose -f docker-compose.production.yml run --rm --entrypoint sh database-backup /opt/bmos-backup/database-restore.sh /backups/<backup-file>`.

The automated backup covers MySQL only. It does not back up camera recordings, uploads, the encryption keys, or the Compose host. Configure and test separate encrypted off-host copies of database backups, camera recordings, uploads, and recovery secrets if they are required for disaster recovery. Before restoring, stop API and worker writes, restore the database and corresponding files, restore the credential-encryption key, then start the services and verify health, a sample recording, and a test login. Define and test business-specific RPO/RTO targets; the local backup volume alone is not a disaster-recovery copy.

### Architecture checklist and deployment limits

- **Modularity and multi-tenancy:** Express routers/services and business/branch-scoped records; API permissions are enforced server-side.
- **Scalability:** API and camera recording worker are separate production services. A single worker owns FFmpeg processes and the shared recording volume.
- **Centralized logging:** Structured container logs are ready for a log collector; deployment-side collection and retention remain required.
- **Automated backups:** Daily encrypted database backups with configurable retention are included. Off-host replication and camera-file backups remain deployment responsibilities.
- **Transactions:** Camera metadata changes and audit entries use Prisma transactions; recording files are intentionally outside database transactions.
- **API versioning:** `/api/v1` is available while existing `/api` routes continue to work.
- **Disaster recovery:** Encrypted restore tooling and operational guidance are included; off-host copies and tested RPO/RTO are required before production.
- **Performance monitoring:** Health checks and request timing are logged; configure alerting and an APM/metrics backend in the deployment environment.
