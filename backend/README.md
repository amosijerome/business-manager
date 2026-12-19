# BMOS Backend

Node.js + Express + TypeScript backend API for the Business Management Operating System.

## Tech Stack

- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **TypeScript** - Type safety
- **Prisma** - Database ORM
- **MySQL** - Database
- **JWT** - Authentication
- **bcrypt** - Password hashing
- **Zod** - Schema validation
- **Helmet** - Security headers
- **CORS** - Cross-origin resource sharing
- **Morgan** - HTTP request logger
- **express-rate-limit** - Rate limiting

## Project Structure

```
src/
├── config/             # Configuration files
│   ├── database.ts    # Prisma client
│   ├── env.ts         # Environment validation
│   └── index.ts       # Config exports
├── controllers/        # Request handlers
├── services/           # Business logic layer
├── repositories/       # Data access layer
├── routes/             # API routes
├── middleware/         # Express middleware
│   ├── auth.ts        # Authentication & authorization
│   ├── validate.ts    # Request validation
│   ├── rateLimiter.ts # Rate limiting
│   └── errorHandler.ts # Error handling
├── validators/         # Zod validation schemas
├── models/             # Data models
├── utils/              # Utility functions
│   ├── response.ts    # API response helpers
│   ├── logger.ts      # Logging utility
│   ├── jwt.ts         # JWT utilities
│   ├── password.ts    # Password utilities
│   └── pagination.ts  # Pagination helpers
├── types/              # TypeScript types
├── app.ts              # Express app configuration
└── server.ts           # Server entry point

prisma/
├── schema.prisma       # Database schema
├── migrations/         # Database migrations
└── seed.ts             # Database seeding

uploads/                # File uploads directory
tests/                  # Test files
```

## Getting Started

### Prerequisites

- Node.js 18+ and npm
- MySQL 8+
- Git

### Installation

1. Install dependencies:
```bash
npm install
```

2. Create environment file:
```bash
cp .env.example .env
```

3. Configure environment variables in `.env`:
```env
NODE_ENV=development
PORT=5000
DATABASE_URL="mysql://root:password@localhost:3306/bmos"
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_REFRESH_SECRET=your-super-secret-refresh-key-change-this-in-production
```

4. Generate Prisma client:
```bash
npm run prisma:generate
```

5. Run database migrations:
```bash
npm run prisma:migrate
```

6. (Optional) Seed the database:
```bash
npm run prisma:seed
```

### Development

Start the development server with auto-reload:
```bash
npm run dev
```

The API will be available at `http://localhost:5000/api`

### Build

Build for production:
```bash
npm run build
```

Start production server:
```bash
npm start
```

### Database

Open Prisma Studio to view/edit data:
```bash
npm run prisma:studio
```

Create a new migration:
```bash
npm run prisma:migrate
```

### Testing

Run tests:
```bash
npm test
```

## Features

### Business Assistant and automated reports
- `GET /api/reports/assistant/insights` returns a sales forecast, operational recommendations, and statistically unusual transaction amounts for review.
- `POST /api/reports/assistant/ask` answers supported business questions from the authenticated user's business data.
- `GET` and `PUT /api/reports/assistant/schedule` read or update the signed-in user's weekly/monthly report email schedule.
- `POST /api/reports/assistant/email` emails the current report to the signed-in user's account email.
- All endpoints require authentication and `reports.view`. Scheduled email delivery requires SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `EMAIL_FROM`, and optionally `SMTP_USER`/`SMTP_PASS`).
- Forecasts are trend estimates from the last 12 complete weeks. Anomaly flags compare recent transaction amounts with a 90-day baseline (at least 20 baseline transactions); they are review prompts, not findings of fraud. This release uses local deterministic analysis and does not send business records to an external AI provider.

### Authentication
- JWT-based authentication
- Access and refresh tokens
- Password hashing with bcrypt
- Token verification middleware
- Role-based access control (RBAC)
- Permission-based authorization

### Security
- Helmet for security headers
- CORS configuration
- Rate limiting (general + auth)
- Input validation with Zod
- SQL injection prevention (Prisma)
- XSS protection
- Password strength validation

### Error Handling
- Global error handler
- Custom error responses
- Validation error formatting
- Prisma error handling
- JWT error handling
- 404 handler

### Utilities
- Response helpers (success, error, validation)
- Logger utility
- JWT utilities
- Password utilities
- Pagination helpers

### Middleware
- Authentication middleware
- Authorization middleware
- Validation middleware
- Rate limiting middleware
- Error handling middleware

## API Endpoints

### Health Check
```
GET /health - Check server health
```

### API Base
```
GET /api - API information
```

### Authentication (Coming Soon)
```
POST /api/auth/register - Register new user
POST /api/auth/login - Login user
POST /api/auth/logout - Logout user
POST /api/auth/refresh - Refresh access token
GET  /api/auth/me - Get current user
POST /api/auth/forgot-password - Request password reset
POST /api/auth/reset-password - Reset password
```

## Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| NODE_ENV | Environment mode | Yes | development |
| PORT | Server port | Yes | 5000 |
| API_PREFIX | API route prefix | No | /api |
| DATABASE_URL | MySQL connection string | Yes | - |
| JWT_SECRET | JWT secret key (min 32 chars) | Yes | - |
| JWT_REFRESH_SECRET | Refresh token secret (min 32 chars) | Yes | - |
| JWT_EXPIRES_IN | Access token expiry | No | 15m |
| JWT_REFRESH_EXPIRES_IN | Refresh token expiry | No | 7d |
| CORS_ORIGIN | Allowed origins | No | http://localhost:3000 |
| RATE_LIMIT_WINDOW_MS | Rate limit window | No | 900000 |
| RATE_LIMIT_MAX_REQUESTS | Max requests per window | No | 100 |

## Architecture

### Layered Architecture

```
Routes → Controllers → Services → Repositories → Database
                ↓
            Middleware
```

- **Routes**: Define API endpoints and apply middleware
- **Controllers**: Handle HTTP requests and responses
- **Services**: Business logic and orchestration
- **Repositories**: Data access and database operations
- **Middleware**: Authentication, validation, error handling

### Authentication Flow

```
1. User sends credentials
2. Controller validates input
3. Service verifies credentials
4. Service generates JWT tokens
5. Tokens sent to client
6. Client includes token in subsequent requests
7. Middleware verifies token
8. Request processed if valid
```

### Authorization Flow

```
1. User authenticated
2. User roles and permissions loaded
3. Permission checked against required permission
4. Access granted or denied
```

## Security Best Practices

1. **Never commit .env files** - Use .env.example as template
2. **Use strong JWT secrets** - Minimum 32 characters
3. **Enable HTTPS in production** - Use SSL/TLS certificates
4. **Validate all inputs** - Use Zod schemas
5. **Use rate limiting** - Prevent abuse
6. **Hash passwords** - Never store plain text
7. **Keep dependencies updated** - Regular security updates
8. **Implement audit logging** - Track sensitive operations
9. **Use prepared statements** - Prisma prevents SQL injection
10. **Set secure headers** - Helmet middleware

## Code Style

- Use TypeScript strict mode
- Follow consistent naming conventions
- Use async/await for asynchronous operations
- Handle errors properly
- Add comments for complex logic
- Use meaningful variable names
- Keep functions small and focused

## Next Steps

- [ ] Implement authentication routes
- [ ] Create user management endpoints
- [ ] Build business management APIs
- [ ] Implement RBAC system
- [ ] Create product management APIs
- [ ] Build inventory management
- [ ] Implement sales APIs
- [ ] Create financial management endpoints
- [ ] Add notification system
- [ ] Implement audit logging
- [ ] Write unit tests
- [ ] Add API documentation (Swagger)

## Contributing

1. Follow the established code structure
2. Write clean, maintainable code
3. Add proper error handling
4. Validate all inputs
5. Test your changes
6. Document new endpoints

## License

Proprietary - All rights reserved
