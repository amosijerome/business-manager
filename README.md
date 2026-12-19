# Smart Business Risk Assessment and Prediction System Using Artificial Intelligence

**Version:** 1.0  
**Research area:** Retail shops  
**Type:** Web-based retail operations and business decision-support system

## Overview

This system helps retail shop owners, sellers, and managers record products, purchases, sales, stock movements, and operating expenses, then review product performance and operational risk signals. Its primary workflow focuses on sales velocity, estimated product profitability, slow-moving stock, stock value, and advisory recommendations for purchasing and stock planning.

The existing authentication, database, and business records are retained. The primary navigation is focused on the retail research scope; other legacy modules and their stored records are not deleted. Risk indicators are transparent decision-support rules. Sales forecasts or machine-learning predictions should only be presented when sufficient, reliable historical data is available and the selected model has been evaluated.

New purchase receipts update product cost using weighted-average costing, including allocated transport costs, and new sales retain a unit-cost snapshot. Profitability and stock valuation are therefore cost-aware for recorded history; older sales without snapshots are explicitly treated as unknown rather than retrospectively assigned today's cost.

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    CLIENT LAYER (Browser)                   │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTPS/REST API
                               ▼
┌─────────────────────────────────────────────────────────────┐
│              FRONTEND (React + TypeScript + Vite)           │
└──────────────────────────────┬──────────────────────────────┘
                               │ REST API / JSON
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 BACKEND (PHP + Laravel 12)                   │
└──────────────────────────────┬──────────────────────────────┘
                               │ Laravel Query Builder / PDO
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    DATABASE (MySQL 8+)                      │
└─────────────────────────────────────────────────────────────┘
```

## Technology Stack

### Frontend
- **React 18+** - UI library
- **TypeScript** - Type safety
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **React Router** - Navigation
- **Axios** - HTTP client
- **Zustand** - State management
- **React Hook Form** - Form handling
- **Zod** - Validation
- **Recharts** - Charts and analytics
- **Lucide React** - Icons

### Backend
- **PHP 8.2+** - Runtime
- **Laravel 12** - Web framework and API
- **MySQL PDO driver** - Database connectivity
- **Laravel Query Builder** - Parameterized SQL against the existing retail schema
- **Hashed bearer tokens** - Short-lived access and rotating refresh tokens
- **Laravel validation / rate limiting** - Request validation and login throttling

### Database
- **MySQL 8+** - Relational database

## Project Structure

```
business-manager/
├── frontend/          # React frontend application
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── store/
│   │   ├── types/
│   │   ├── utils/
│   │   └── routes/
│   └── package.json
│
├── php-api/           # Laravel API for retail operations and risk assessment
│   ├── app/
│   ├── routes/api.php
│   ├── database/migrations/
│   └── composer.json
├── backend/           # Retained legacy source and existing MySQL schema/migrations
│
├── docs/              # Documentation
├── docker-compose.yml # Docker configuration
└── README.md
```

## Retail Shop Workflows

- Sign in with an existing shop user and permission set.
- Maintain the product catalog, categories, current costs, selling prices, and reorder levels.
- Record branch stock additions/subtractions with a reason and a stock-movement record.
- Record POS sales from available branch stock; sales and stock movements are committed together.
- Create supplier purchase orders, record actual partial receipts, and update stock and weighted-average cost transactionally.
- Record operating expenses, require approval before including them in estimated net profit, and retain approved expense records.
- Review a 7-, 30-, or 90-day product risk register with sales velocity, low-stock, declining-sales, slow-moving-stock, and estimated profitability signals.
- Review a four-week linear sales trend only when 12 complete weeks include transactions in at least 8 weeks. It is advisory, not a validated machine-learning forecast; recommendations do not automatically order stock.

The Laravel API is tenant-scoped to each user's business and (where assigned) branch. Product removal is an archive/status change rather than a hard delete, and existing records are retained. The API-token migration adds `api_access_tokens`; the retail-cost migrations add sale-time unit-cost and purchase transport-cost fields and backfill business IDs on existing sale and purchase-order item lines. They do not recreate or truncate business tables.

New purchase receipts update stock and product cost using weighted-average costing; recorded transport costs are allocated to line value. New sales snapshot the current weighted-average cost for historical gross-profit analysis. Old sale lines without a cost snapshot remain unknown and are excluded from gross-profit totals; the system does not silently apply today's cost to them. Legacy modules and Node/Prisma source are retained but are not linked from the focused retail navigation and are not yet all migrated to Laravel.

## Getting Started

### Prerequisites
- PHP 8.2+ with `pdo_mysql` enabled
- Composer
- Node.js 18+ and npm
- MySQL 8+
- Git

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd business-manager
```

2. Set up Laravel and the existing MySQL database:
```bash
cd php-api
composer install
cp .env.example .env
php artisan key:generate
# Set DB_HOST, DB_DATABASE, DB_USERNAME, DB_PASSWORD, and FRONTEND_URL.
# Enable the pdo_mysql PHP extension. Existing business tables must already be present.
php artisan migrate
```

3. Set up the frontend:
```bash
cd frontend
npm install
cp .env.example .env
# Configure your .env file
npm run dev
```

### Environment Variables

**Laravel API (.env):**
```env
APP_KEY=...
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=bmos
DB_USERNAME=...
DB_PASSWORD=...
```

**Frontend (.env):**
```env
VITE_API_URL=http://localhost:5001/api
```

### Local development

On Windows, install PHP 8.2+, Composer, Node.js, and MySQL. Enable the PHP `pdo_mysql` extension and configure `php-api/.env` to point to the existing MySQL database. The API's only schema migration adds hashed API-token storage; it does not recreate or clear the shop's existing tables or records. Start the frontend and Laravel API with `npm run dev`. The React API client uses `http://localhost:5001/api` by default; the health check is `/api/health`.

The active Laravel API includes tenant-scoped authentication, product and party management, POS sales and returns, purchase receiving and supplier payments, expenses and approvals, inventory movements, customer payments, risk assessment, business-profile configuration, reports, and a record-grounded business assistant. Gross-profit analysis uses sale-time unit-cost snapshots; missing historical costs are reported as unavailable rather than guessed. Sales forecasts from the AI service are model-evaluated statistical forecasts with explicit limitations. Product demand in the product profile is a separate four-week linear trend projection, shown only with 12 complete historical weeks and activity in at least 8 weeks; it is advisory, not a validated product-demand model.

The current platform is not yet a complete implementation of every capability in the broader retail-platform specification. The assistant is rule-based rather than an LLM and does not retain conversation history; recommendation decisions are not persisted; recurring expenses, a searchable support center, persisted user language/theme/privacy preferences, and profile-picture workflows are not implemented. Report exports currently provide CSV, CSV-compatible `.xls`, and print-oriented HTML for browser PDF printing—not native XLSX or generated PDF documents. Legacy Node/Prisma source and database migrations remain in `backend/` for workflows not yet moved; they are not the API started by `npm run dev`.

## Development Phases

- [x] Phase 1: System Foundation (In Progress)
  - Project setup
  - Database design
  - Authentication
  - RBAC implementation
  - Business and branch management

- [ ] Phase 2: Core Business Operations
  - Customers and suppliers
  - Products and categories
  - Inventory management

- [ ] Phase 3: Sales & Finance
  - Sales and orders
  - Quotations and invoices
  - Payments and expenses

- [ ] Phase 4: Human Resources
  - Employee management
  - Departments and positions
  - Attendance and leave

- [ ] Phase 5: Analytics
  - Dashboard development
  - Report generation
  - Data visualization

- [ ] Phase 6: Production
  - Testing and optimization
  - Security hardening
  - Deployment setup

## API Documentation

Check API availability at `http://localhost:5001/api/health`.

## Security

- HTTPS in production
- Password hashing with bcrypt
- Hashed bearer tokens with short-lived access credentials and rotating refresh credentials
- Input validation and sanitization
- SQL injection prevention
- XSS protection
- CORS configuration
- Rate limiting
- Audit logging

## Contributing

This is a private business management system. Contribution guidelines will be defined as the project progresses.

## AI and Deployment Architecture

- The React frontend communicates with the Laravel REST API.
- Laravel owns authentication, authorization, retail transactions and tenant isolation.
- The FastAPI AI service is isolated on `127.0.0.1:8001` and exposes health, forecast and anomaly endpoints.
- Forecasts use Pandas, NumPy, Scikit-learn and XGBoost where suitable, with chronological holdout evaluation.
- PostgreSQL remains an infrastructure adaptation option for production; the current local implementation uses SQLite and MySQL-compatible retail schema patterns.
- Encrypted MySQL backup and restore scripts are in `deploy/database-backup.sh` and `deploy/database-restore.sh`.

## License

Proprietary - All rights reserved

## Support

For support and questions, contact the development team.

---

**Built with ❤️ for efficient business management**
"# business-manager" 
